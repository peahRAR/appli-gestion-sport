import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UsersController } from './users.controller';

describe('UsersController — avatar/licence réservés aux admins', () => {
  let controller: UsersController;
  let usersService: { update: jest.Mock; upsertUserLicense: jest.Mock; findOne: jest.Mock; remove: jest.Mock };
  let listsMembersService: { removeAllByUserId: jest.Mock };
  let auditLogService: { record: jest.Mock };

  beforeEach(() => {
    usersService = { update: jest.fn(), upsertUserLicense: jest.fn(), findOne: jest.fn(), remove: jest.fn() };
    listsMembersService = { removeAllByUserId: jest.fn() };
    auditLogService = { record: jest.fn() };
    controller = new UsersController(usersService as any, listsMembersService as any, {} as any, auditLogService as any);
  });

  const req = (role: number) => ({ user: { role, id: 'self-id' } });
  const avatarFile = { fieldname: 'file' } as any;

  describe('update() — avatar', () => {
    it('rejects a non-admin (role 0) sending a file, even for their own account', async () => {
      await expect(
        controller.update('self-id', avatarFile, {}, req(0)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('allows an admin (role 1) sending a file for another account', async () => {
      // uploadFileToGCS isn't reachable without GCS creds in this unit test —
      // stub it out to isolate the authorization check being tested here.
      (controller as any).uploadFileToGCS = jest.fn().mockResolvedValue('https://cdn/avatar.jpg');
      (controller as any).emptyGCSFolder = jest.fn().mockResolvedValue(undefined);

      await controller.update('other-id', avatarFile, {}, req(1));
      expect(usersService.update).toHaveBeenCalledWith(
        'other-id',
        expect.objectContaining({ avatar: 'https://cdn/avatar.jpg' }),
      );
    });

    it('allows a non-admin PATCH with no file (regular profile fields)', async () => {
      await controller.update('self-id', undefined as any, { weight: 70 }, req(0));
      expect(usersService.update).toHaveBeenCalledWith('self-id', { weight: 70 });
    });
  });

  describe('update() — grade/formation', () => {
    it('rejects a non-admin (role 0) sending grade/formation, even for their own account', async () => {
      await expect(
        controller.update('self-id', undefined as any, { grade: 'bleu' }, req(0)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('allows an admin (role 1) to set grade/formation on another account', async () => {
      await controller.update('other-id', undefined as any, { grade: 'bleu', formation: 'BF1' }, req(1));
      expect(usersService.update).toHaveBeenCalledWith('other-id', { grade: 'bleu', formation: 'BF1' });
    });
  });

  describe('addOrUpdateLicense()', () => {
    it('rejects a non-admin (role 0), even for their own licence', () => {
      expect(() =>
        controller.addOrUpdateLicense('self-id', { federationCode: 'FMMAF', number: '123' }, req(0)),
      ).toThrow(ForbiddenException);
      expect(usersService.upsertUserLicense).not.toHaveBeenCalled();
    });

    it('allows an admin (role 1) to set a licence on another account', () => {
      controller.addOrUpdateLicense('other-id', { federationCode: 'FMMAF', number: '123' }, req(1));
      expect(usersService.upsertUserLicense).toHaveBeenCalledWith('other-id', 'FMMAF', '123');
    });

    it('allows a super admin (role 2)', () => {
      controller.addOrUpdateLicense('other-id', { federationCode: 'FMMAF', number: '123' }, req(2));
      expect(usersService.upsertUserLicense).toHaveBeenCalledWith('other-id', 'FMMAF', '123');
    });
  });

  describe('update() — identité (nom, prénom, sexe, date de naissance)', () => {
    it.each(['name', 'firstname', 'gender', 'birthday'])(
      'rejects a non-admin (role 0) changing %s on their own account',
      async field => {
        await expect(
          controller.update('self-id', undefined as any, { [field]: 'x' }, req(0)),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(usersService.update).not.toHaveBeenCalled();
      },
    );

    it('allows an admin (role 1) to change identity fields on another account', async () => {
      const patch = { name: 'Dupont', firstname: 'Jean', gender: false, birthday: '1990-01-01' };
      await controller.update('other-id', undefined as any, patch, req(1));
      expect(usersService.update).toHaveBeenCalledWith('other-id', patch);
    });
  });

  describe('bulkRemove()', () => {
    const ID_A = '11111111-1111-1111-1111-111111111111';
    const ID_B = '22222222-2222-2222-2222-222222222222';

    it('deletes every listed account and records one audit entry', async () => {
      usersService.findOne.mockResolvedValue({ avatar: null });
      const res = await controller.bulkRemove({ ids: [ID_A, ID_B, ID_A] }, req(2));
      expect(res).toEqual({ deletedCount: 2, deleted: [ID_A, ID_B], failed: [] });
      expect(usersService.remove).toHaveBeenCalledTimes(2);
      expect(listsMembersService.removeAllByUserId).toHaveBeenCalledTimes(2);
      expect(auditLogService.record).toHaveBeenCalledWith('self-id', 'bulk_delete_users', 2);
    });

    it('keeps going when one account fails and reports it', async () => {
      usersService.findOne.mockImplementation(async id => (id === ID_A ? null : { avatar: null }));
      const res = await controller.bulkRemove({ ids: [ID_A, ID_B] }, req(2));
      expect(res).toEqual({ deletedCount: 1, deleted: [ID_B], failed: [ID_A] });
    });

    it.each([
      [{}],
      [{ ids: [] }],
      [{ ids: ['not-a-uuid'] }],
      [{ ids: 'x' }],
    ])('rejects an invalid payload %j', async body => {
      await expect(controller.bulkRemove(body as any, req(2))).rejects.toBeInstanceOf(BadRequestException);
      expect(usersService.remove).not.toHaveBeenCalled();
    });

    it('refuses to delete the caller\'s own account', async () => {
      const self = '33333333-3333-3333-3333-333333333333';
      await expect(
        controller.bulkRemove({ ids: [ID_A, self] }, { user: { role: 2, id: self } }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(usersService.remove).not.toHaveBeenCalled();
    });
  });
});
