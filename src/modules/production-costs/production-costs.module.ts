import { Module } from '@nestjs/common';
import { ProductionCostsService } from './production-costs.service';
import { ProductionCostsController } from './production-costs.controller';
import { CostReviewService } from './cost-review.service';
import { ReviewSummarizerService } from './review-summarizer.service';
import { ReviewAuditService } from './review-audit.service';
import { ProjectAccessService } from '../../common/services/project-access.service';

@Module({
  controllers: [ProductionCostsController],
  providers: [
    ProductionCostsService,
    CostReviewService,
    ReviewSummarizerService,
    ReviewAuditService,
    ProjectAccessService,
  ],
})
export class ProductionCostsModule {}
