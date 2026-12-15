import { ForbiddenException } from '@nestjs/common';
import { ListsMembersController } from './lists-members.controller';

describe('ListsMembersController — on ne touche qu\'à sa propre inscription', () => {
  let controller: ListsMembersController;
  let service: { update: jest.Mock; findOne: jest.Mock; findParticipants: jest.Mock };
  const req = (role: number, id = 'self-id') => ({ user: { role, id } });

  beforeEach(() => {
    service = { update: jest.fn(), findOne: jest.fn(), findParticipants: jest.fn() };
    controller = new ListsMembersController(service as any, {} as any);
  });

  it('refuse qu\'un membre (re)inscrive ou désinscrive quelqu\'un d\'autre', () => {
    expect(() => controller.update(1, 'other-id', { isParticipant: false } as any, req(0)))
      .toThrow(ForbiddenException);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('laisse un membre gérer sa propre inscription', () => {
    controller.update(1, 'self-id', { isParticipant: true } as any, req(0));
    expect(service.update).toHaveBeenCalledWith(1, 'self-id', { isParticipant: true }, req(0).user);
  });

  it('laisse un admin gérer l\'inscription d\'un autre', () => {
    controller.update(1, 'other-id', { isParticipant: true } as any, req(1));
    expect(service.update).toHaveBeenCalled();
  });

  it('refuse qu\'un membre consulte l\'inscription d\'un autre', () => {
    expect(() => controller.findOne('1', 'other-id', req(0))).toThrow(ForbiddenException);
  });

  it('ne demande les champs admin (licence, paiement) que pour un admin', () => {
    controller.findParticipant(1, req(0));
    expect(service.findParticipants).toHaveBeenLastCalledWith(1, false);
    controller.findParticipant(1, req(2));
    expect(service.findParticipants).toHaveBeenLastCalledWith(1, true);
  });
});
