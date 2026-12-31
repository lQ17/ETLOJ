import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { HardwareController } from "./hardware.controller";
import { HardwareService } from "./hardware.service";

@Module({
  imports: [PrismaModule],
  controllers: [HardwareController],
  providers: [HardwareService],
  exports: [HardwareService],
})
export class HardwareModule {}
