import { BadRequestException } from '@nestjs/common';
import { isOpenForMembers, parsePublishAt, resolvePublication } from './publication';

const now = new Date('2026-12-20T10:00:00Z');
const start = new Date('2026-12-22T18:00:00Z');

describe('parsePublishAt', () => {
  it('undefined = inchangé, null/vide = retirer', () => {
    expect(parsePublishAt(undefined)).toBeUndefined();
    expect(parsePublishAt(null)).toBeNull();
    expect(parsePublishAt('')).toBeNull();
  });
  it('lit une date ISO', () => {
    expect(parsePublishAt('2026-12-21T19:00:00.000Z')?.toISOString()).toBe('2026-12-21T19:00:00.000Z');
  });
  it('refuse une valeur invalide', () => {
    expect(() => parsePublishAt('demain')).toThrow(BadRequestException);
    expect(() => parsePublishAt(42)).toThrow(BadRequestException);
  });
});

describe('resolvePublication', () => {
  it('visible ⇒ pas de date', () => {
    expect(resolvePublication({ isVisible: true, publishAt: new Date('2026-12-21T00:00:00Z') }, start, now))
      .toEqual({ isVisible: true, publishAt: null });
  });
  it('masqué sans date reste masqué', () => {
    expect(resolvePublication({ isVisible: false, publishAt: null }, start, now))
      .toEqual({ isVisible: false, publishAt: null });
  });
  it('date future ⇒ masqué jusque-là', () => {
    const at = new Date('2026-12-21T19:00:00Z');
    expect(resolvePublication({ isVisible: false, publishAt: at }, start, now))
      .toEqual({ isVisible: false, publishAt: at });
  });
  it('date passée ⇒ publié tout de suite', () => {
    expect(resolvePublication({ isVisible: false, publishAt: new Date('2026-12-20T09:59:00Z') }, start, now))
      .toEqual({ isVisible: true, publishAt: null });
  });
  it('date après le début du cours ⇒ refus', () => {
    expect(() => resolvePublication({ isVisible: false, publishAt: start }, start, now))
      .toThrow('La date de publication doit être avant le début du cours.');
  });
});

describe('isOpenForMembers', () => {
  it('visible = ouvert', () => {
    expect(isOpenForMembers({ isVisible: true }, now)).toBe(true);
  });
  it('masqué sans date = fermé', () => {
    expect(isOpenForMembers({ isVisible: false, publishAt: null }, now)).toBe(false);
  });
  it('masqué avec date échue = ouvert', () => {
    expect(isOpenForMembers({ isVisible: false, publishAt: new Date('2026-12-20T09:00:00Z') }, now)).toBe(true);
  });
  it('masqué avec date future = fermé', () => {
    expect(isOpenForMembers({ isVisible: false, publishAt: new Date('2026-12-20T11:00:00Z') }, now)).toBe(false);
  });
});
