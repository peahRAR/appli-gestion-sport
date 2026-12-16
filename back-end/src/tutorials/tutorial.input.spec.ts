import { BadRequestException } from '@nestjs/common';
import { assertSameIds, assertTimeRange, parseCategoryInput, parseTechniqueInput, parseYoutube } from './tutorial.input';
import { TutorialEditorGuard } from './tutorial-editor.guard';

describe('parseYoutube', () => {
  it.each([
    ['https://www.youtube.com/watch?v=mo6XnLTqN8Q', 'mo6XnLTqN8Q', null],
    ['https://youtu.be/mo6XnLTqN8Q?t=13', 'mo6XnLTqN8Q', 13],
    ['youtube.com/shorts/-gYAU93WGpY', '-gYAU93WGpY', null],
    ['https://m.youtube.com/watch?v=4_vox0ownp8&t=1m5s', '4_vox0ownp8', 65],
    ['https://www.youtube-nocookie.com/embed/G6b7XNim-9s?start=20', 'G6b7XNim-9s', 20],
    ['https://www.youtube.com/live/BVvOOMoYVzY', 'BVvOOMoYVzY', null],
    ['BVvOOMoYVzY', 'BVvOOMoYVzY', null],
  ])('%s', (input, id, start) => {
    expect(parseYoutube(input)).toEqual({ id, start });
  });

  it.each(['', 'https://vimeo.com/123', 'https://evil.com/watch?v=mo6XnLTqN8Q', 'https://youtube.com/watch?v=trop-court'])(
    'refuse %s', input => expect(parseYoutube(input)).toBeNull(),
  );
});

describe('parseTechniqueInput', () => {
  const base = { categoryId: 1, name: '  Triangle  ', video: 'https://youtu.be/3itjvzIJXvY?t=13' };

  it('création : nettoie et reprend le début du lien', () => {
    expect(parseTechniqueInput(base, false)).toEqual({
      categoryId: 1, name: 'Triangle', youtubeId: '3itjvzIJXvY', startSeconds: 13,
    });
  });

  it('un début saisi l’emporte sur celui du lien', () => {
    expect(parseTechniqueInput({ ...base, startSeconds: 5 }, false).startSeconds).toBe(5);
  });

  it('création : champs obligatoires', () => {
    expect(() => parseTechniqueInput({ ...base, name: ' ' }, false)).toThrow(BadRequestException);
    expect(() => parseTechniqueInput({ ...base, video: 'nope' }, false)).toThrow(BadRequestException);
    expect(() => parseTechniqueInput({ ...base, categoryId: '1' }, false)).toThrow(BadRequestException);
  });

  it('modification partielle : seuls les champs envoyés', () => {
    expect(parseTechniqueInput({ theme: '' }, true)).toEqual({ theme: null });
  });

  it('secondes invalides refusées', () => {
    expect(() => parseTechniqueInput({ startSeconds: -1 }, true)).toThrow(BadRequestException);
    expect(() => parseTechniqueInput({ endSeconds: 1.5 }, true)).toThrow(BadRequestException);
  });
});

describe('divers', () => {
  it('fin après début', () => {
    expect(() => assertTimeRange(20, 20)).toThrow(BadRequestException);
    expect(() => assertTimeRange(13, null)).not.toThrow();
  });

  it('couleur inconnue refusée', () => {
    expect(() => parseCategoryInput({ name: 'A', color: 'fuchsia' }, false)).toThrow(BadRequestException);
    expect(parseCategoryInput({ name: 'A', color: 'jaune' }, false)).toEqual({ name: 'A', color: 'jaune' });
  });

  it('réordonnancement : exactement les éléments existants', () => {
    expect(assertSameIds([3, 1, 2], [1, 2, 3])).toEqual([3, 1, 2]);
    expect(() => assertSameIds([1, 2], [1, 2, 3])).toThrow(BadRequestException);
    expect(() => assertSameIds([1, 1, 2], [1, 2, 3])).toThrow(BadRequestException);
  });
});

describe('TutorialEditorGuard', () => {
  const ctx = (user: any) => ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as any;
  it('délègue au service (super admin / droit délégué)', async () => {
    const canEdit = jest.fn().mockResolvedValue(false);
    const guard = new TutorialEditorGuard({ canEdit } as any);
    await expect(guard.canActivate(ctx({ id: 'u', role: 1 }))).resolves.toBe(false);
    expect(canEdit).toHaveBeenCalledWith({ id: 'u', role: 1 });
  });
});
