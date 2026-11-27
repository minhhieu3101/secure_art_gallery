import { jest } from '@jest/globals';
import { RolesGuard } from './roles.guard';
import { Role } from '../../commons/enum/roles.enum';

type AnyMock = jest.Mock<(...args: any[]) => any>;

describe('RolesGuard', () => {
    let guard: RolesGuard;
    let reflector: { get: AnyMock };
    let jwtService: { verifyToken: AnyMock };
    let userService: { getYourInfo: AnyMock };
    let sessionService: { getSessionById: AnyMock };
    let request: any;
    let context: any;

    beforeEach(() => {
        reflector = {
            get: jest.fn<(...args: any[]) => any>().mockReturnValue([Role.admin]),
        };

        jwtService = {
            verifyToken: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
                id: 'user-1',
                sid: 'sid-1',
            }),
        };

        userService = {
            getYourInfo: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
                id: 'user-1',
                role: Role.admin,
            }),
        };

        sessionService = {
            getSessionById: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
                id: 'sid-1',
            }),
        };

        request = {
            headers: {
                authorization: 'Bearer valid-token',
            },
        };

        context = {
            getHandler: jest.fn(),
            switchToHttp: () => ({
                getRequest: () => request,
            }),
        };

        guard = new RolesGuard(reflector as any, jwtService as any, userService as any, sessionService as any);

        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('allows a user whose role is included in the route roles', async () => {
        await expect(guard.canActivate(context)).resolves.toBe(true);

        expect(jwtService.verifyToken).toHaveBeenCalledWith('valid-token');
        expect(sessionService.getSessionById).toHaveBeenCalledWith('sid-1');
        expect(userService.getYourInfo).toHaveBeenCalledWith('user-1');

        expect(request.userId).toBe('user-1');
        expect(request.userRole).toBe(Role.admin);
        expect(request.sid).toBe('sid-1');
    });

    it('rejects a user whose role is not permitted', async () => {
        userService.getYourInfo.mockResolvedValue({
            id: 'user-1',
            role: Role.user,
        });

        await expect(guard.canActivate(context)).rejects.toMatchObject({
            status: 406,
        });
    });

    it('rejects requests without a bearer token', async () => {
        request.headers.authorization = undefined;

        await expect(guard.canActivate(context)).rejects.toMatchObject({
            status: 400,
        });

        expect(jwtService.verifyToken).not.toHaveBeenCalled();
    });

    it('rejects requests when the token cannot be verified', async () => {
        jwtService.verifyToken.mockRejectedValue(new Error('invalid token'));

        await expect(guard.canActivate(context)).rejects.toMatchObject({
            status: 400,
        });

        expect(userService.getYourInfo).not.toHaveBeenCalled();
    });

    it('rejects requests when the session is not active', async () => {
        sessionService.getSessionById.mockRejectedValue(new Error('session expired'));

        await expect(guard.canActivate(context)).rejects.toMatchObject({
            status: 400,
        });

        expect(userService.getYourInfo).not.toHaveBeenCalled();
    });
});
