import { HttpException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { SessionsService } from './sessions.service';

type AnyMock = jest.Mock<(...args: any[]) => any>;

describe('SessionsService', () => {
    let service: SessionsService;
    let repository: {
        save: AnyMock;
        count: AnyMock;
        getByCondition: AnyMock;
    };
    let configService: { get: AnyMock };

    const user = { id: 'user-1' } as any;

    beforeEach(() => {
        repository = {
            save: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({ id: 'session-1' }),

            count: jest.fn<(...args: any[]) => Promise<number>>().mockResolvedValue(2),

            getByCondition: jest.fn<(...args: any[]) => Promise<any>>(),
        };

        configService = {
            get: jest.fn<(...args: any[]) => any>().mockReturnValue('7d'),
        };

        service = new SessionsService(repository as any, configService as any);
    });

    it('creates a session with refresh token, expiry and user', async () => {
        const result = await service.createSession('refresh-token', user);

        expect(repository.save).toHaveBeenCalledWith(
            expect.objectContaining({
                refreshToken: 'refresh-token',
                user,
                expired_at: expect.any(Date),
            }),
        );

        expect(result).toEqual({ id: 'session-1' });
    });

    it('rejects session creation when refresh token is null', async () => {
        await expect(service.createSession(null as any, user)).rejects.toBeInstanceOf(HttpException);

        expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects session creation when user is null', async () => {
        await expect(service.createSession('refresh-token', null as any)).rejects.toBeInstanceOf(HttpException);

        expect(repository.save).not.toHaveBeenCalled();
    });

    it('allows a user with fewer than five active sessions', async () => {
        repository.count.mockResolvedValue(4);

        await expect(service.checkActiveSessions(user)).resolves.toBe(true);
    });

    it('blocks a user who already has five active sessions', async () => {
        repository.count.mockResolvedValue(5);

        await expect(service.checkActiveSessions(user)).resolves.toBe(false);
    });

    it('queries only sessions that are not revoked and have not expired', async () => {
        repository.count.mockResolvedValue(1);

        await service.checkActiveSessions(user);

        const where = repository.count.mock.calls[0][0].where;

        expect(where.user).toBe(user);
        expect(where.revoked_at).toBeDefined();
        expect(where.expired_at).toBeDefined();
    });

    it('returns an active session by id', async () => {
        const session = { id: 'session-1' };

        repository.getByCondition.mockResolvedValue(session);

        await expect(service.getSessionById('session-1')).resolves.toBe(session);

        expect(repository.getByCondition).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ id: 'session-1' }),
                relations: { user: true },
            }),
        );
    });

    it('rejects when the session does not exist or is inactive', async () => {
        repository.getByCondition.mockResolvedValue(null);

        await expect(service.getSessionById('missing')).rejects.toThrow('Can not find the session');
    });

    it('rejects when no active session matches the refresh token', async () => {
        repository.getByCondition.mockResolvedValue(null);

        await expect(service.getSessionByRefreshToken('bad-token')).rejects.toThrow('Can not find the session');
    });
});
