import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { OptionalJwtGuard } from "../auth/optional-jwt.guard";
import { CreateHardwareSubmissionDto } from "./dto/create-submission.dto";
import { SaveProgressDto } from "./dto/save-progress.dto";
import { SyncProgressDto } from "./dto/sync-progress.dto";
import { HardwareService } from "./hardware.service";

@Controller("hardware")
export class HardwareController {
  constructor(private readonly hardwareService: HardwareService) {}

  @Get("missions")
  @UseGuards(OptionalJwtGuard)
  listMissions(@CurrentUser() user: { id: number } | null) {
    return this.hardwareService.listMissions(user?.id);
  }

  @Get("missions/:key")
  @UseGuards(OptionalJwtGuard)
  getMission(
    @Param("key") key: string,
    @CurrentUser() user: { id: number } | null,
  ) {
    return this.hardwareService.getMission(key, user?.id);
  }

  @Get("progress")
  @UseGuards(JwtAuthGuard)
  getProgress(@CurrentUser("id") userId: number) {
    return this.hardwareService.getProgress(userId);
  }

  @Post("progress/sync")
  @UseGuards(JwtAuthGuard)
  syncProgress(
    @CurrentUser("id") userId: number,
    @Body() dto: SyncProgressDto,
  ) {
    return this.hardwareService.syncProgress(userId, dto);
  }

  @Put("progress/:key")
  @UseGuards(JwtAuthGuard)
  saveDraft(
    @CurrentUser("id") userId: number,
    @Param("key") key: string,
    @Body() dto: SaveProgressDto,
  ) {
    return this.hardwareService.saveDraft(userId, key, dto);
  }

  @Post("submissions")
  @UseGuards(JwtAuthGuard)
  submit(
    @CurrentUser("id") userId: number,
    @Body() dto: CreateHardwareSubmissionDto,
  ) {
    return this.hardwareService.submit(userId, dto);
  }
}
