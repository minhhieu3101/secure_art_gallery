import { ConfigService } from '@nestjs/config';
import { UserService } from './../users/users.service';
import { Injectable, HttpException } from '@nestjs/common';
import { User } from '../users/users.entity';
import { jwtService } from '../jwts/jwts.service';
import { ERROR } from '../../commons/errorHandling/errorHandling';
import { SessionsService } from '../sessions/sessions.service';

@Injectable()
export class AuthService {
    constructor(
        private readonly userService: UserService,
        private readonly JwtService: jwtService,
        private readonly configService: ConfigService,
        private readonly sessionService: SessionsService,
    ) {}

    async register(user: any): Promise<User> {
        try {
            const newUser = await this.userService.createUser(user);
            return newUser;
        } catch (err) {
            throw err;
        }
    }

    async login(email: string, password: string): Promise<any> {
        try {
            const user = await this.userService.findUserForLogin(email, password);

            const userId = user.id;

            if (!(await this.sessionService.checkActiveSessions(user))) {
                throw new HttpException('The user is logged in on 4 devices', 500);
            }

            const refreshToken = await this.JwtService.signToken(
                { id: userId },
                {
                    expiresIn: this.configService.get<string>('JWT_REFRESH_TOKEN_EXPIRATION_TIME'),
                },
            );

            // Compare the user's assigned role with the roles required by the endpoint.
            const session = await this.sessionService.createSession(refreshToken, user);

            // Include role in the access token.
            // Generate an access token containing the user's authentication information.
            // The token is used to identify authenticated users when accessing protected endpoints.
            const accessToken = await this.JwtService.signToken(
                {
                    id: userId,
                    sid: session.id,
                    role: user.role,
                    username: user.username
                },
                {
                    expiresIn: this.configService.get<string>('JWT_ACCESS_TOKEN_EXPIRATION_TIME'),
                },
            );

            return {
                accessToken,
                refreshToken,
                sid: session.id,
            };
        } catch (err) {
            throw err;
        }
    }

    // Validate the refresh token before issuing a new access token.
    // Invalid or expired tokens must be rejected.
    async refreshAccessToken(sid: string, refreshToken_input: string): Promise<any> {
        try {
            const session = await this.sessionService.getSessionById(sid);

            if (session.refreshToken !== refreshToken_input) {
                throw new HttpException('Refresh Token is not correct', 401);
            }

            const user = session.user;

            if (!user) {
                throw new HttpException(ERROR.USER_NOT_FOUND.message, ERROR.USER_NOT_FOUND.statusCode);
            }

            // Include role again whenever a new access token is issued.
            const accessToken = await this.JwtService.signToken(
                {
                    id: user.id,
                    sid: session.id,
                    role: user.role,
                    username: user.username
                },
                {
                    expiresIn: this.configService.get<string>('JWT_ACCESS_TOKEN_EXPIRATION_TIME'),
                },
            );

            return { accessToken };
        } catch (err) {
            throw err;
        }
    }

    // Invalidate the user's session during logout.
    // This prevents the previous session from being reused.
    async logout(sid: string) {
        if (!sid) {
            return { message: 'Logged out successfully' };
        }

        try {
            const session = await this.sessionService.getSessionById(sid);

            if (session && !session.revoked_at) {
                session.revoked_at = new Date();
                await session.save();
            }
        } catch (error) {
            // If the session no longer exists, still allow logout.
            console.error('Logout session error:', error);
        }

        return { message: 'Logged out successfully' };
    }
}
