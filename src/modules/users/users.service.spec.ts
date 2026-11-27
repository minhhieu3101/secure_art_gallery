import { jest } from '@jest/globals';
import { HttpException } from '@nestjs/common';
import { UserService } from './users.service';
import { UserRepository } from './users.repository';
import { MailSenderService } from '../mail_sender/mail_sender.service';
import { AuditService } from '../audit/audit.service';
import { UserStatus } from '../../commons/enum/users.enum';
import { Role } from '../../commons/enum/roles.enum';
import { hashPassword, comparePassword } from '../../utils/encrypt.utils';

describe('UserService', () => {
    let service: UserService;
    let userRepository: jest.Mocked<UserRepository>;
    let emailService: jest.Mocked<MailSenderService>;
    let auditService: jest.Mocked<AuditService>;
    let hashedPassword: string;

    const mockUser = () => ({
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
        password: hashedPassword,
        activeCode: '123456',
        role: 'user',
        status: UserStatus.active,
        updatedAt: new Date(),
    });

    beforeEach(async () => {
        hashedPassword = await hashPassword('password123');

        userRepository = {
            checkUserExist: jest.fn(),
            save: jest.fn(),
            getByCondition: jest.fn(),
            getAll: jest.fn(),
            update: jest.fn(),
        } as unknown as jest.Mocked<UserRepository>;

        emailService = {
            sendMail: jest.fn(),
        } as unknown as jest.Mocked<MailSenderService>;

        auditService = {
            appendLog: jest.fn(),
            readAllLogs: jest.fn(),
            readLog: jest.fn(),
        } as unknown as jest.Mocked<AuditService>;

        service = new UserService(userRepository, emailService, auditService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    // 1. createUser
    describe('createUser', () => {
        it('should create a new user successfully', async () => {
            const input = {
                username: 'testuser',
                email: 'test@example.com',
                password: 'password123',
            };

            const savedUser = {
                ...input,
                id: 'user-1',
                password: hashedPassword,
            };

            userRepository.checkUserExist.mockResolvedValue(null as any);
            emailService.sendMail.mockResolvedValue('123456' as any);
            userRepository.save.mockResolvedValue(savedUser as any);

            // Keep the original password before service potentially mutates input.
            const originalPassword = input.password;
            const result = await service.createUser(input);

            expect(userRepository.checkUserExist).toHaveBeenCalledWith(input.username, input.email);
            expect(emailService.sendMail).toHaveBeenCalledWith(input.email);
            expect(userRepository.save).toHaveBeenCalled();
            expect(result).toEqual(savedUser);
            expect(auditService.appendLog).toHaveBeenCalledWith('user-1', 'CREATE NEW USER testuser SUCCESS');

            // Verify password is hashed before saving.
            const savedData = userRepository.save.mock.calls[0][0] as any;

            expect(savedData.password).not.toBe(originalPassword);
            expect(await comparePassword(originalPassword, savedData.password)).toBe(true);
        });

        it('should allow creating a user when the existing account is deleted', async () => {
            const input = {
                username: 'testuser',
                email: 'test@example.com',
                password: 'password123',
            };

            userRepository.checkUserExist.mockResolvedValue({
                status: UserStatus.deleted,
            } as any);

            emailService.sendMail.mockResolvedValue('123456' as any);
            userRepository.save.mockResolvedValue({
                ...input,
                id: 'user-1',
            } as any);

            await service.createUser(input);

            expect(userRepository.save).toHaveBeenCalled();
            expect(auditService.appendLog).toHaveBeenCalled();
        });

        it('should throw an exception if username or email already exists', async () => {
            userRepository.checkUserExist.mockResolvedValue({
                status: UserStatus.active,
            } as any);

            await expect(
                service.createUser({
                    username: 'testuser',
                    email: 'test@example.com',
                    password: 'password123',
                }),
            ).rejects.toThrow(HttpException);

            expect(userRepository.save).not.toHaveBeenCalled();
            expect(emailService.sendMail).not.toHaveBeenCalled();
        });
    });

    // 2. findUserForLogin
    describe('findUserForLogin', () => {
        it('should return user when credentials are correct', async () => {
            const user = mockUser();
            userRepository.getByCondition.mockResolvedValue(user as any);

            const result = await service.findUserForLogin('test@example.com', 'password123');

            expect(result).toEqual(user);
        });

        it('should throw an exception when user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.findUserForLogin('wrong@example.com', 'password123')).rejects.toThrow(HttpException);
        });

        it('should throw an exception when password is incorrect', async () => {
            userRepository.getByCondition.mockResolvedValue(mockUser() as any);

            await expect(service.findUserForLogin('test@example.com', 'wrongpassword')).rejects.toThrow(HttpException);
        });

        it('should reject inactive users', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.inactive,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.findUserForLogin('test@example.com', 'password123')).rejects.toThrow(HttpException);
        });

        it('should reject deleted users', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.deleted,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.findUserForLogin('test@example.com', 'password123')).rejects.toThrow(HttpException);
        });
    });

    // 3. verifyUser
    describe('verifyUser', () => {
        it('should verify user successfully with correct OTP', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.inactive,
                activeCode: '123456',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.verifyUser('test@example.com', '123456');

            expect(user.status).toBe(UserStatus.active);
            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(auditService.appendLog).toHaveBeenCalledWith('user-1', 'VERIFY USER testuser SUCCESS');
            expect(result.message).toContain('Verified account');
        });

        it('should throw an exception when user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.verifyUser('test@example.com', '123456')).rejects.toThrow(HttpException);
        });

        it('should reject an already verified user', async () => {
            userRepository.getByCondition.mockResolvedValue(mockUser() as any);

            await expect(service.verifyUser('test@example.com', '123456')).rejects.toThrow(HttpException);
        });

        it('should reject a deleted user', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.deleted,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.verifyUser('test@example.com', '123456')).rejects.toThrow(HttpException);
        });

        it('should reject an incorrect OTP', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.inactive,
                activeCode: '123456',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.verifyUser('test@example.com', '999999')).rejects.toThrow(HttpException);

            expect(userRepository.save).not.toHaveBeenCalled();
        });
    });

    // 4. sendOTP
    describe('sendOTP', () => {
        it('should send OTP successfully', async () => {
            const user = mockUser();

            userRepository.getByCondition.mockResolvedValue(user as any);
            emailService.sendMail.mockResolvedValue('654321' as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.sendOTP('test@example.com');

            expect(emailService.sendMail).toHaveBeenCalledWith('test@example.com');
            expect(user.activeCode).toBe('654321');
            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(result.message).toContain('Sending OTP');
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.sendOTP('unknown@example.com')).rejects.toThrow(HttpException);
        });

        it('should reject a deleted user', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.deleted,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.sendOTP('test@example.com')).rejects.toThrow(HttpException);
        });
    });

    // 5. forgotPassword
    describe('forgotPassword', () => {
        it('should reset password successfully with correct OTP', async () => {
            const user = {
                ...mockUser(),
                activeCode: '123456',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.forgotPassword('test@example.com', '123456', 'newpassword123');

            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(await comparePassword('newpassword123', user.password)).toBe(true);
            expect(auditService.appendLog).toHaveBeenCalledWith('user-1', 'CHANGE PASSWORD FOR USER testuser SUCCESS');
            expect(result.message).toContain('Change password');
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.forgotPassword('unknown@example.com', '123456', 'newpassword123')).rejects.toThrow(
                HttpException,
            );
        });

        it('should reject a deleted user', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.deleted,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.forgotPassword('test@example.com', '123456', 'newpassword123')).rejects.toThrow(
                HttpException,
            );
        });

        it('should reject an incorrect OTP', async () => {
            const user = {
                ...mockUser(),
                activeCode: '123456',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.forgotPassword('test@example.com', '999999', 'newpassword123')).rejects.toThrow(
                HttpException,
            );

            expect(userRepository.save).not.toHaveBeenCalled();
        });
    });

    // 6. getYourInfo
    describe('getYourInfo', () => {
        it('should return user information', async () => {
            const user = mockUser();
            userRepository.getByCondition.mockResolvedValue(user as any);

            const result = await service.getYourInfo('user-1');

            expect(result).toEqual(user);
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.getYourInfo('unknown-user')).rejects.toThrow(HttpException);
        });
    });

    // 7. getbyEmail
    describe('getbyEmail', () => {
        it('should return user by email', async () => {
            const user = mockUser();
            userRepository.getByCondition.mockResolvedValue(user as any);

            const result = await service.getbyEmail('test@example.com');

            expect(result).toEqual(user);
        });

        it('should return null if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            const result = await service.getbyEmail('unknown@example.com');

            expect(result).toBeNull();
        });
    });

    // 8. getAllUser
    describe('getAllUser', () => {
        it('should return all users', async () => {
            const users = [mockUser(), mockUser()];
            userRepository.getAll.mockResolvedValue(users as any);

            const result = await service.getAllUser();

            expect(result).toEqual(users);
            expect(userRepository.getAll).toHaveBeenCalled();
        });
    });

    // 9. changePassword
    describe('changePassword', () => {
        it('should change password successfully', async () => {
            const user = {
                ...mockUser(),
                password: 'oldpassword',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.changePassword('user-1', 'oldpassword', 'newpassword');

            expect(user.password).toBe('newpassword');
            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(auditService.appendLog).toHaveBeenCalledWith('user-1', 'CHANGE PASSWORD FOR USER testuser SUCCESS');
            expect(result.message).toContain('Change password');
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.changePassword('unknown-user', 'oldpassword', 'newpassword')).rejects.toThrow(
                HttpException,
            );
        });

        it('should reject an incorrect current password', async () => {
            const user = {
                ...mockUser(),
                password: 'oldpassword',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.changePassword('user-1', 'wrongpassword', 'newpassword')).rejects.toThrow(
                HttpException,
            );

            expect(userRepository.save).not.toHaveBeenCalled();
        });
    });

    // 10. updateUser
    describe('updateUser', () => {
        it('should update user successfully', async () => {
            const info = { username: 'updatedUser' };

            userRepository.update.mockResolvedValue({ affected: 1 } as any);

            const result = await service.updateUser('user-1', info);

            expect(userRepository.update).toHaveBeenCalledWith('user-1', info);
            expect(result).toEqual({ affected: 1 });
        });

        it('should throw HttpException if update fails', async () => {
            userRepository.update.mockRejectedValue(new Error('Database error'));

            await expect(
                service.updateUser('user-1', {
                    username: 'updatedUser',
                }),
            ).rejects.toThrow(HttpException);
        });
    });

    // 11. grantPermission
    describe('grantPermission', () => {
        it('should grant a new role successfully', async () => {
            const user = {
                ...mockUser(),
                role: 'user',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.grantPermission('user-1', 'admin');

            expect(user.role).toBe('admin');
            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(auditService.appendLog).toHaveBeenCalledWith(
                'user-1',
                'GRANT USER testuser PERMISSION TO ROLE admin SUCCESS',
            );
            expect(result.message).toContain('Grant permission');
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.grantPermission('unknown-user', 'admin')).rejects.toThrow(HttpException);
        });

        it('should reject an inactive user', async () => {
            const user = {
                ...mockUser(),
                status: UserStatus.inactive,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.grantPermission('user-1', 'admin')).rejects.toThrow(HttpException);
        });

        it('should reject assigning the same role', async () => {
            const user = {
                ...mockUser(),
                role: 'admin',
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.grantPermission('user-1', 'admin')).rejects.toThrow(HttpException);

            expect(userRepository.save).not.toHaveBeenCalled();
        });
    });

    // 12. deleteUser
    describe('deleteUser', () => {
        it('should delete a normal user successfully', async () => {
            const user = {
                ...mockUser(),
                role: 'user',
                status: UserStatus.active,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);
            userRepository.save.mockResolvedValue(user as any);

            const result = await service.deleteUser('user-1');

            expect(user.status).toBe(UserStatus.deleted);
            expect(userRepository.save).toHaveBeenCalledWith(user);
            expect(auditService.appendLog).toHaveBeenCalledWith('user-1', 'DELETE USER testuser SUCCESS');
            expect(result.message).toContain('Deleted user');
        });

        it('should throw an exception if user does not exist', async () => {
            userRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.deleteUser('unknown-user')).rejects.toThrow(HttpException);
        });

        it('should not allow deleting an admin user', async () => {
            const user = {
                ...mockUser(),
                role: Role.admin,
            };

            userRepository.getByCondition.mockResolvedValue(user as any);

            await expect(service.deleteUser('user-1')).rejects.toThrow(HttpException);

            expect(userRepository.save).not.toHaveBeenCalled();
        });
    });

    // 13. getAllLogs
    describe('getAllLogs', () => {
        it('should return all audit logs', async () => {
            const logs = [{ action: 'LOGIN' }, { action: 'LOGOUT' }];

            auditService.readAllLogs.mockResolvedValue(logs as any);

            const result = await service.getAllLogs();

            expect(result).toEqual(logs);
            expect(auditService.readAllLogs).toHaveBeenCalled();
        });
    });

    // 14. getLogbyUserID
    describe('getLogbyUserID', () => {
        it('should return audit logs for a specific user', async () => {
            const logs = [{ action: 'LOGIN', userId: 'user-1' }];

            auditService.readLog.mockResolvedValue(logs as any);

            const result = await service.getLogbyUserID('user-1');

            expect(result).toEqual(logs);
            expect(auditService.readLog).toHaveBeenCalledWith('user-1');
        });
    });
});
