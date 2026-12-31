import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { UserModule } from "./user/user.module";
import { ProblemModule } from "./problem/problem.module";
import { SubmissionModule } from "./submission/submission.module";
import { RankingModule } from "./ranking/ranking.module";
import { ProblemListModule } from "./problem-list/problem-list.module";
import { TagModule } from "./tag/tag.module";
import { SolutionModule } from "./solution/solution.module";
import { AnnouncementModule } from "./announcement/announcement.module";
import { StatsModule } from "./stats/stats.module";
import { AiModule } from "./ai/ai.module";
import { FeedbackModule } from "./feedback/feedback.module";
import { McpModule } from "./mcp/mcp.module";
import { HardwareModule } from "./hardware/hardware.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    UserModule,
    ProblemModule,
    SubmissionModule,
    RankingModule,
    ProblemListModule,
    TagModule,
    SolutionModule,
    AnnouncementModule,
    StatsModule,
    AiModule,
    FeedbackModule,
    McpModule,
    HardwareModule,
  ],
})
export class AppModule {}
