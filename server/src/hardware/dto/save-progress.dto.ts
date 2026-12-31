import { IsString, MaxLength } from "class-validator";

export class SaveProgressDto {
  @IsString()
  @MaxLength(65536)
  savedCode!: string;
}
