import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

// Validate incoming user data to prevent malformed or unexpected input.
// Invalid values are rejected before reaching the business logic.
export class sendOtpDTO {
    @ApiProperty()
    @IsEmail()
    @IsString()
    @IsNotEmpty()
    email: string;
}