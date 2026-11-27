
import { HttpException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { jest } from '@jest/globals';

describe('AuthService', () => {
    const user = {
        id: 'user-1',
        username: 'binh',
        email: 'binh@example.com',
        role: 'Admin',
    };

    type AsyncMock<TArgs extends unknown[], TResult> = jest.Mock<
        (...args: TArgs) => Promise<TResult>
    >;

    let service: AuthService;

    let userService: {
        findUserForLogin: AsyncMock<[string, string], typeof user>;
        createUser: jest.Mock;
    };

    let jwtService: {
        signToken: AsyncMock<[any, any], string>;
    };

    let configService: {
        get: jest.Mock<(key: string) => string>;
    };

    let sessionService: {
        checkActiveSessions: AsyncMock<[typeof user], boolean>;
        createSession: AsyncMock<[string, typeof user], { id: string }>;
        getSessionById: AsyncMock<[string], any>;
    };

    beforeEach(() => {
        userService = {
            findUserForLogin: jest
                .fn<(...args: [string, string]) => Promise<typeof user>>()
                .mockResolvedValue(user),

            createUser: jest.fn(),
        };

        jwtService = {
            signToken: jest
                .fn<(...args: [any, any]) => Promise<string>>()
                .mockResolvedValue('signed-token'),
        };

        configService = {
            get: jest.fn<(key: string) => string>(
                (key: string) =>
                    key === 'JWT_REFRESH_TOKEN_EXPIRATION_TIME'
                        ? '7d'
                        : '15m',
            ),
        };

        sessionService = {
            checkActiveSessions: jest
                .fn<(...args: [typeof user]) => Promise<boolean>>()
                .mockResolvedValue(true),

            createSession: jest
                .fn<(...args: [string, typeof user]) => Promise<{ id: string }>>()
                .mockResolvedValue({ id: 'session-1' }),

            getSessionById: jest
                .fn<(...args: [string]) => Promise<any>>(),
        };

        service = new AuthService(
            userService as any,
            jwtService as any,
            configService as any,
            sessionService as any,
        );
    });

    it('should authenticate user and create tokens', async () => {
        const result = await service.login(user.email, 'Password123!');

        expect(userService.findUserForLogin).toHaveBeenCalledWith(
            user.email,
            'Password123!',
        );

        expect(sessionService.checkActiveSessions).toHaveBeenCalledWith(user);

        expect(sessionService.createSession).toHaveBeenCalledWith(
            'signed-token',
            user,
        );

        expect(jwtService.signToken).toHaveBeenCalledTimes(2);

        expect(jwtService.signToken).toHaveBeenNthCalledWith(
            1,
            { id: user.id },
            { expiresIn: '7d' },
        );

        expect(jwtService.signToken).toHaveBeenNthCalledWith(
            2,
            {
                id: user.id,
                sid: 'session-1',
                role: user.role,
                username: user.username,
            },
            { expiresIn: '15m' },
        );

        expect(result).toEqual({
            accessToken: 'signed-token',
            refreshToken: 'signed-token',
            sid: 'session-1',
        });
    });

    it('should reject login when active session limit is reached', async () => {
        sessionService.checkActiveSessions.mockResolvedValue(false);

        await expect(
            service.login(user.email, 'Password123!'),
        ).rejects.toBeInstanceOf(HttpException);

        expect(jwtService.signToken).not.toHaveBeenCalled();
        expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('should reject an incorrect refresh token', async () => {
        sessionService.getSessionById.mockResolvedValue({
            id: 'session-1',
            refreshToken: 'stored-refresh-token',
            user,
        });

        await expect(
            service.refreshAccessToken('session-1', 'wrong-refresh-token'),
        ).rejects.toThrow('Refresh Token is not correct');

        expect(jwtService.signToken).not.toHaveBeenCalled();
    });

    it('should issue a new access token with a valid refresh token', async () => {
        sessionService.getSessionById.mockResolvedValue({
            id: 'session-1',
            refreshToken: 'refresh-token',
            user,
        });

        const result = await service.refreshAccessToken(
            'session-1',
            'refresh-token',
        );

        expect(jwtService.signToken).toHaveBeenCalledWith(
            {
                id: user.id,
                sid: 'session-1',
                role: user.role,
                username: user.username,
            },
            { expiresIn: '15m' },
        );

        expect(result).toEqual({
            accessToken: 'signed-token',
        });
    });

    it('should return success when logout has no session ID', async () => {
        await expect(service.logout('')).resolves.toEqual({
            message: 'Logged out successfully',
        });

        expect(sessionService.getSessionById).not.toHaveBeenCalled();
    });

    it('should revoke an active session on logout', async () => {
        const session = {
            revoked_at: null as Date | null,
            save: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
        };

        sessionService.getSessionById.mockResolvedValue(session);

        await expect(service.logout('session-1')).resolves.toEqual({
            message: 'Logged out successfully',
        });

        expect(session.revoked_at).toBeInstanceOf(Date);
        expect(session.save).toHaveBeenCalledTimes(1);
    });
});
