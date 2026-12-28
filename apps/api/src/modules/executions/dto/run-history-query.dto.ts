import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  type ExecutionSort,
  type ExecutionTrigger,
  executionSorts,
  executionTriggers,
} from "@workflow/contracts";
import { type RunStatus, runStatuses } from "@workflow/fsm";
import {
  IsIn,
  IsISO8601,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from "class-validator";

export class RunHistoryQueryDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  before?: string;
}

export class WorkspaceRunsDto extends RunHistoryQueryDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(100)
  search?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(100)
  nodeKind?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(256)
  nodeKey?: string;
  @ValidateIf((_, v) => v !== undefined) @IsIn(["retry", "failed"]) attempt?:
    | "retry"
    | "failed";
  @ValidateIf((_, v) => v !== undefined) @IsUUID() workflowId?: string;
  @ApiPropertyOptional({ enum: [...runStatuses, "active", "finished"] })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn([...runStatuses, "active", "finished"])
  status?: RunStatus | "active" | "finished";
  @ApiPropertyOptional({ enum: executionTriggers })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(executionTriggers)
  trigger?: ExecutionTrigger;
  @ApiPropertyOptional({ enum: executionSorts })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(executionSorts)
  sort?: ExecutionSort;
  @ApiPropertyOptional({ enum: ["asc", "desc"] })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(["asc", "desc"])
  direction?: "asc" | "desc";
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  from?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  until?: string;
}

export class AnalyticsDto {
  @IsISO8601({ strict: true }) from!: string;
  @IsISO8601({ strict: true }) until!: string;
}
