import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TutorialCategory } from './tutorial-category.entity';
import { TutorialTechnique } from './tutorial-technique.entity';
import { TutorialFavorite } from './tutorial-favorite.entity';
import { TutorialsService } from './tutorials.service';
import { TutorialsController } from './tutorials.controller';
import { TutorialEditorGuard } from './tutorial-editor.guard';

@Module({
  imports: [TypeOrmModule.forFeature([TutorialCategory, TutorialTechnique, TutorialFavorite])],
  controllers: [TutorialsController],
  providers: [TutorialsService, TutorialEditorGuard],
})
export class TutorialsModule { }
