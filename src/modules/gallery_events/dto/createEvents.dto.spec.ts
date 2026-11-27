
import { validate } from 'class-validator';
import {
    EventGalleryDto,
    EventRoomDto,
} from './createEvents.dto';

describe('Gallery event DTO validation', () => {
    it('should accept a valid gallery event email', async () => {
        const dto = Object.assign(
            new EventGalleryDto(),
            {
                email: 'visitor@example.com',
            },
        );

        await expect(
            validate(dto),
        ).resolves.toHaveLength(0);
    });

    it('should reject an invalid gallery event email', async () => {
        const dto = Object.assign(
            new EventGalleryDto(),
            {
                email: 'invalid-email',
            },
        );

        const errors = await validate(dto);

        expect(
            errors.some((error) => error.property === 'email'),
        ).toBe(true);
    });

    it('should accept a valid room event email and room number', async () => {
        const dto = Object.assign(
            new EventRoomDto(),
            {
                email: 'visitor@example.com',
                room_number: 101,
            },
        );

        await expect(
            validate(dto),
        ).resolves.toHaveLength(0);
    });

    it('should reject a non-numeric room number', async () => {
        const dto = Object.assign(
            new EventRoomDto(),
            {
                email: 'visitor@example.com',
                room_number: '101' as any,
            },
        );

        const errors = await validate(dto);

        expect(
            errors.some((error) => error.property === 'room_number'),
        ).toBe(true);
    });
});
