import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

export class SyncProgressItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  missionKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(65536)
  savedCode?: string;

  @IsOptional()
  @IsNumber()
  updatedAt?: number;

  @IsOptional()
  @IsBoolean()
  claimedCompleted?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(65536)
  candidateCode?: string;
}

export class SyncProgressDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SyncProgressItemDto)
  items!: SyncProgressItemDto[];
}
