import { IsEnum, IsNotEmpty } from "class-validator";
import { Role } from "../../../commons/enum/roles.enum";
import { ApiProperty } from "@nestjs/swagger";

// Validate incoming user data to prevent malformed or unexpected input.
// Invalid values are rejected before reaching the business logic.
export class GrantDTO {
    @ApiProperty({ enum: Role })
    @IsNotEmpty()
    @IsEnum(Role)
    role: Role;
}