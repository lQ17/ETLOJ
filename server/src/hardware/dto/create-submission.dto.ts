import { IsString, MaxLength, MinLength } from "class-validator";

export class CreateHardwareSubmissionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  missionKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(65536)
  code!: string;
}
