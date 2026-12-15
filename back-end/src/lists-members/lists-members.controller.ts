import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  ForbiddenException,
  Post,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { DisciplineService } from '../discipline/discipline.service';
import { ListsMembersService } from './lists-members.service';
import { UpdateListsMemberDto } from './dto/update-lists-member.dto';
import { AdminRoleGuard } from 'src/common/guard/admin.guard';
import { isAdminRole } from 'src/common/utils/roles';

// Un membre n'agit que sur sa propre inscription ; un admin sur toutes.
function assertSelfOrAdmin(req: any, userId: string): void {
  if (req.user?.id !== userId && !isAdminRole(req.user?.role)) {
    throw new ForbiddenException('Tu ne peux modifier que ta propre inscription.');
  }
}

@Controller('lists-members')
export class ListsMembersController {
  constructor(
    private readonly listsMembersService: ListsMembersService,
    private readonly disciplineService: DisciplineService,
  ) {}

  private async assertCanMarkAbsence(req: any): Promise<void> {
    if (!(await this.disciplineService.canMarkAbsence(req.user))) {
      throw new ForbiddenException('Tu n\'as pas le droit de signaler les absences.');
    }
  }

  // Déclarées AVANT ':eventId/:userId' pour ne pas être capturées par elle.
  @Get('absences/recent')
  async recentCoursesForAbsence(@Request() req) {
    await this.assertCanMarkAbsence(req);
    return this.listsMembersService.listRecentCoursesForAbsence();
  }

  @Post(':eventId/:userId/no-show')
  async markNoShow(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Request() req,
  ) {
    await this.assertCanMarkAbsence(req);
    return this.listsMembersService.markNoShow(eventId, userId, req.user.id);
  }

  @Get(':eventId/:userId/cancel-preview')
  cancelPreview(
    @Param('eventId', ParseIntPipe) eventId: number,
    @Param('userId') userId: string,
    @Request() req,
  ) {
    assertSelfOrAdmin(req, userId);
    return this.listsMembersService.previewCancellation(eventId, userId);
  }

  @UseGuards(AdminRoleGuard)
  @Get()
  findAll() {
    return this.listsMembersService.findAll();
  }

  @UseGuards(AdminRoleGuard)
  @Get('by-event/:eventId')
  findAllByIdEvent(@Param('eventId') eventId: number) {
    return this.listsMembersService.findAllByIdEvent(eventId);
  }

  @Get('participants/:eventId')
  findParticipant(@Param('eventId') eventId: number, @Request() req) {
    return this.listsMembersService.findParticipants(eventId, isAdminRole(req.user?.role));
  }

  @Get('waitlist/:eventId')
  findWaitlist(@Param('eventId') eventId: number) {
    return this.listsMembersService.findWaitlist(eventId);
  }

  @Get(':eventId/:userId')
  findOne(@Param('eventId') eventId: string, @Param('userId') userId: string, @Request() req) {
    assertSelfOrAdmin(req, userId);
    return this.listsMembersService.findOne(+eventId, userId);
  }

  @Patch(':eventId/:userId')
  update(
    @Param('eventId') eventId: number,
    @Param('userId') userId: string,
    @Body() updateListsMemberDto: UpdateListsMemberDto,
    @Request() req,
  ) {
    assertSelfOrAdmin(req, userId);
    return this.listsMembersService.update(
      eventId,
      userId,
      updateListsMemberDto,
      req.user,
    );
  }

  @UseGuards(AdminRoleGuard)
  @Delete(':eventId/:userId')
  remove(@Param('eventId') eventId: string, @Param('userId') userId: string) {
    return this.listsMembersService.remove(+eventId, userId);
  }
}
