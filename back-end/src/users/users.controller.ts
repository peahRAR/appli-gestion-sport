import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  Delete,
  Request,
  UploadedFile,
  UseInterceptors,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  UseGuards,
  forwardRef,
  Inject,
  Logger,
} from '@nestjs/common';
import { UsersService } from './services/users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { Storage } from '@google-cloud/storage';
import { multerOptions } from '../multer/multer.config';
import { Public } from 'src/common/decorators/public.decorator';
import { UserIdOradminRoleGuard } from '../common/guard/users.guard';
import { SelfOrSuperAdminGuard } from '../common/guard/self-or-superadmin.guard';
import { AdminRoleGuard } from '../common/guard/admin.guard';
import { SuperadminRoleGuard } from '../common/guard/super-admin.guard';
import { AuditLogService } from '../audit/services/audit-log.service';
import { ListsMembersService } from 'src/lists-members/lists-members.service';
import { ConfigService } from '@nestjs/config';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { isAdminRole } from '../common/utils/roles';

const ADMIN_ONLY_FIELDS = ['grade', 'formation', 'name', 'firstname', 'gender', 'birthday'];
const BULK_DELETE_MAX = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('users')
export class UsersController {
  // Créez une instance de Storage avec vos informations d'authentification
  private storage: Storage;
  private bucketName: string;
  private readonly logger = new Logger(UsersController.name);

  constructor(
    private readonly usersService: UsersService,
    @Inject(forwardRef(() => ListsMembersService))
    private readonly listsMembersService: ListsMembersService,
    private readonly configService: ConfigService,
    private readonly auditLogService: AuditLogService,
  ) { }

  async onModuleInit() {
    await this.initializeStorage();
  }

  private async initializeStorage(): Promise<void> {
    const keyFilename = this.configService.get<string>('GOOGLE_APPLICATION_CREDENTIALS');
    const projectId = this.configService.get<string>('PROJECT_ID');
    const bucketName = this.bucketName = this.configService.get<string>('BUCKET_NAME');

    this.storage = new Storage({
      projectId: projectId,
      keyFilename: keyFilename,
    });

    this.bucketName = bucketName;
  }

  private async uploadFileToGCS(file: Express.Multer.File, destination: string): Promise<string> {

    // Enlever les apostrophes du nom du bucket
    const bucketName = this.bucketName.replace(/'/g, "");

    const bucket = this.storage.bucket(bucketName);
    const fileUpload = bucket.file(destination);

    const stream = fileUpload.createWriteStream({
      metadata: {
        contentType: file.mimetype,
      },
      resumable: false,
    });

    return new Promise<string>((resolve, reject) => {
      stream.on('error', (err) => {
        reject(err);
      });

      stream.on('finish', async () => {
        let publicUrl = this.configService.get<string>('PUBLIC_URL');
        publicUrl = publicUrl.replace(/'/g, ""); // Supprimer les apostrophes

        const fullUrl = `https://${publicUrl}/${bucketName}/${destination}`;
        resolve(fullUrl);
      });


      if (file.buffer) {
        stream.end(file.buffer);
      } else {
        reject(new Error('Le buffer du fichier est vide.'));
      }
    });
  }

  private async emptyGCSFolder(folderPath: string): Promise<void> {
    // Enlever les apostrophes du nom du bucket
    const bucketName = this.bucketName.replace(/'/g, "");

    const bucket = this.storage.bucket(bucketName);

    const options = {
      prefix: folderPath,
    };

    try {
      const [files] = await bucket.getFiles(options);
      await Promise.all(files.map((file) => file.delete()));
    } catch (error) {
      console.error("Erreur lors de la vidange du dossier :", error.message);
      console.error("Détails de l'erreur :", error);
      throw error;
    }
  }

  // Creer User
  @Public()
  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  // Lister les fédérations
  @Public()
  @Get('federations')
  listFeds() {
    return this.usersService.listFederations();
  }

  // Comptes désactivés automatiquement pour inactivité (distinct de la
  // notion existante `isActive` / comptes en attente d'activation).
  @UseGuards(AdminRoleGuard)
  @Get('inactive/deactivated')
  listDeactivatedForInactivity() {
    return this.usersService.findDeactivatedForInactivity();
  }

  @UseGuards(AdminRoleGuard)
  @Patch(':id/reactivate')
  async reactivateUser(@Param('id') id: string) {
    await this.usersService.reactivateUser(id);
    return { message: 'Compte réactivé.' };
  }

  // Vérifier la validité d'un lien de réinitialisation (sans le consommer),
  // pour prévenir l'utilisateur avant qu'il ne saisisse un nouveau mot de passe.
  @Public()
  @Get('reset-password/validate')
  async validateResetToken(@Query('token') token: string) {
    return this.usersService.validateResetToken(token);
  }

  // Réinitialiser le mot de passe — le token voyage dans le corps de la
  // requête, plus besoin de le détourner en Authorization: Bearer.
  @Public()
  @Patch('reset-password')
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;
    await this.usersService.resetPassword(token, newPassword);
    return { message: 'Mot de passe réinitialisé avec succès.' };
  }

  // Liste des Users — données personnelles déchiffrées : administrateurs uniquement.
  @UseGuards(AdminRoleGuard)
  @Get()
  findAll() {
    Logger.log("route user findAll", "UsersController");
    return this.usersService.findAll();
  }

  // Trouver un User — soi-même ou un administrateur.
  @UseGuards(UserIdOradminRoleGuard)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOneWithFmmafInfo(id);
  }

  // Modifier un User
  @UseGuards(UserIdOradminRoleGuard)
  @Patch(':id')
  @UseInterceptors(multerOptions.interceptor)
  async update(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Request() req,
  ) {
    let data;
    // On parse le body user pour récuperer un objet
    if (body.user) {
      data = JSON.parse(body.user);
    } else {
      data = body;
    }

    if (data && typeof data === 'object' && 'license' in data) {
      delete data.license;
    }

    // Photo de profil, identité (nom, prénom, sexe, date de naissance) et
    // grade/formation FMMAF réservés aux administrateurs (lecture seule pour
    // l'utilisateur lui-même) — UserIdOradminRoleGuard laisse passer le
    // self-service, donc c'est ici qu'on distingue les deux cas.
    const targetsAdminOnlyField = !!file
      || (data && typeof data === 'object' && ADMIN_ONLY_FIELDS.some(f => f in data));
    if (targetsAdminOnlyField && !isAdminRole(req.user?.role)) {
      throw new ForbiddenException(
        'Seul un administrateur peut modifier la photo de profil, le nom, le prénom, le sexe, la date de naissance, le grade ou la formation.',
      );
    }

    // Si un avatar est envoyé, uploadez-le sur GCS et mettez à jour l'URL de l'avatar dans les données de l'utilisateur
    if (file) {
      const timestamp = Date.now(); // Obtenez le timestamp actuel
      const destination = `avatars/${id}/${timestamp}`;

      // Vider le dossier de l'utilisateur avant d'uploader la nouvelle image
      const userFolder = `avatars/${id}`;
      await this.emptyGCSFolder(userFolder);

      const avatarUrl = await this.uploadFileToGCS(file, destination);
      data.avatar = avatarUrl;
    }
    // Mettez à jour l'utilisateur dans la base de données
    return this.usersService.update(id, data);
  }

  // Supprimer un User — seul le titulaire du compte ou le Super Admin peuvent supprimer
  @UseGuards(SelfOrSuperAdminGuard)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    const user = await this.usersService.findOne(id);
    if (!user) {
      throw new NotFoundException('Utilisateur non trouvé');
    }
    return this.deleteUserAndData(id, !!user.avatar);
  }

  // Suppression groupée — Super Admin uniquement. Chaque compte est supprimé
  // indépendamment : un échec sur l'un n'empêche pas la suppression des autres,
  // et la réponse détaille ce qui a été fait.
  @UseGuards(SuperadminRoleGuard)
  @Post('bulk-delete')
  async bulkRemove(@Body() body: { ids?: unknown }, @Request() req) {
    const ids = Array.isArray(body?.ids) ? body.ids : null;
    if (!ids || ids.length === 0 || ids.length > BULK_DELETE_MAX
      || !ids.every(id => typeof id === 'string' && UUID_RE.test(id))) {
      throw new BadRequestException(
        `La liste d'identifiants est invalide (entre 1 et ${BULK_DELETE_MAX} comptes).`,
      );
    }
    const uniqueIds = [...new Set(ids as string[])];
    if (uniqueIds.includes(req.user?.id)) {
      throw new BadRequestException('Tu ne peux pas supprimer ton propre compte avec la suppression groupée.');
    }

    const deleted: string[] = [];
    const failed: string[] = [];
    for (const id of uniqueIds) {
      try {
        const user = await this.usersService.findOne(id);
        if (!user) {
          failed.push(id);
          continue;
        }
        await this.deleteUserAndData(id, !!user.avatar);
        deleted.push(id);
      } catch (error) {
        this.logger.warn(`Suppression groupée : échec pour ${id}: ${error?.message || error}`);
        failed.push(id);
      }
    }

    await this.auditLogService.record(req.user.id, 'bulk_delete_users', deleted.length);
    return { deletedCount: deleted.length, deleted, failed };
  }

  private async deleteUserAndData(id: string, hasAvatar: boolean): Promise<void> {
    await this.listsMembersService.removeAllByUserId(id);

    if (hasAvatar) {
      // Best-effort: an unreachable/misconfigured storage bucket must never
      // block account deletion itself (a security-relevant action) — an
      // orphaned avatar folder is a much smaller problem than an account
      // that can't be removed.
      try {
        const avatarPath = `avatars/${id}`;
        await this.deleteFolderFromGCS(avatarPath);
      } catch (error) {
        this.logger.warn(`Échec de la suppression de l'avatar GCS pour l'utilisateur ${id}: ${error?.message || error}`);
      }
    }

    await this.usersService.remove(id);
  }

  private async deleteFolderFromGCS(folderPath: string): Promise<void> {
    const bucketName = this.bucketName.replace(/'/g, "");

    const bucket = this.storage.bucket(bucketName);

    // Récupérer la liste des fichiers dans le dossier
    const [files] = await bucket.getFiles({
      prefix: folderPath,
    });

    // Supprimer chaque fichier dans le dossier
    await Promise.all(files.map((file) => file.delete()));

    // Supprimer le dossier lui-même
    await bucket.deleteFiles({
      prefix: folderPath,
    });
  }

  @UseGuards(UserIdOradminRoleGuard)
  @Get(':id/licenses')
  getLicenses(@Param('id') id: string) {
    return this.usersService.getUserLicenses(id);
  }

  @UseGuards(UserIdOradminRoleGuard)
  @Post(':id/licenses')
  addOrUpdateLicense(
    @Param('id') id: string,
    @Body() dto: { federationCode: string; number: string | null },
    @Request() req,
  ) {
    // Licence réservée aux administrateurs, y compris pour son propre compte
    // — UserIdOradminRoleGuard laisse passer le self-service, donc c'est ici
    // qu'on le bloque réellement.
    if (!isAdminRole(req.user?.role)) {
      throw new ForbiddenException('Seul un administrateur peut modifier une licence.');
    }
    return this.usersService.upsertUserLicense(id, dto.federationCode, dto.number);
  }
}
