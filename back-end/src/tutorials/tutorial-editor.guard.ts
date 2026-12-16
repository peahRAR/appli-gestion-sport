import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { TutorialsService } from './tutorials.service';

/** Accès en écriture au tutoriel : Super Admin ou droit délégué. */
@Injectable()
export class TutorialEditorGuard implements CanActivate {
  constructor(private readonly tutorials: TutorialsService) { }

  canActivate(context: ExecutionContext): Promise<boolean> {
    return this.tutorials.canEdit(context.switchToHttp().getRequest().user);
  }
}
