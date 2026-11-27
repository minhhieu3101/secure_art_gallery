import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsNotEmpty, IsString, Length, MinLength } from 'class-validator';

 // Validate incoming user data to prevent malformed or unexpected input.
// Invalid values are rejected before reaching the business logic.
export class CreateAccountDto {
    @ApiProperty()
    @IsNotEmpty()
    @IsString()
    @MinLength(6)
    username: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @MinLength(6)
    password: string;

    @ApiProperty()
    @IsEmail()
    @IsNotEmpty()
    email: string;
}
