import { ApiProperty } from "@nestjs/swagger";
import type { ApprovalDecision } from "@workflow/contracts";
import {
  IsIn,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";

export class ApprovalDto {
  @ApiProperty({ type: String, enum: ["approved", "rejected"] })
  @IsIn(["approved", "rejected"])
  decision!: ApprovalDecision["decision"];

  @ApiProperty({ required: false, type: String, maxLength: 500 })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/^(?:[^\p{Cc}\p{Cs}]|[\r\n\t])*$/u)
  @MaxLength(500)
  comment?: string;
}
