
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

describe('LoginDto validation', () => {
    it('should accept a valid email and non-empty password', async () => {
        const dto = Object.assign(new LoginDto(), {
            email: 'person@example.com',
            password: 'Password123!',
        });

        await expect(
            validate(dto),
        ).resolves.toHaveLength(0);
    });

    it('should reject an invalid email', async () => {
        const dto = Object.assign(new LoginDto(), {
            email: 'not-an-email',
            password: 'Password123!',
        });

        const errors = await validate(dto);

        expect(
            errors.some((error) => error.property === 'email'),
        ).toBe(true);
    });

    it('should reject a missing password', async () => {
        const dto = Object.assign(new LoginDto(), {
            email: 'person@example.com',
            password: '',
        });

        const errors = await validate(dto);

        expect(
            errors.some((error) => error.property === 'password'),
        ).toBe(true);
    });

    it('should reject a non-string password', async () => {
        const dto = Object.assign(new LoginDto(), {
            email: 'person@example.com',
            password: 12345 as any,
        });

        const errors = await validate(dto);

        expect(
            errors.some((error) => error.property === 'password'),
        ).toBe(true);
    });
});
