-- CreateTable
CREATE TABLE `Source` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `homeUrl` VARCHAR(768) NOT NULL,
    `feedUrl` VARCHAR(768) NULL,
    `type` ENUM('RSS', 'API', 'MANUAL') NOT NULL,
    `tier` ENUM('T1', 'T2', 'T3') NOT NULL,
    `language` VARCHAR(8) NOT NULL DEFAULT 'en',
    `defaultCategoryId` INTEGER NULL,
    `fetchConfig` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `reliabilityScore` DOUBLE NULL,
    `lastFetchedAt` DATETIME(3) NULL,
    `lastStatus` VARCHAR(16) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Source_code_key`(`code`),
    INDEX `Source_isActive_tier_idx`(`isActive`, `tier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Category` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(48) NOT NULL,
    `nameZh` VARCHAR(48) NOT NULL,
    `nameEn` VARCHAR(48) NOT NULL,
    `descriptionZh` VARCHAR(200) NULL,
    `descriptionEn` VARCHAR(200) NULL,
    `iconKey` VARCHAR(32) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Category_slug_key`(`slug`),
    INDEX `Category_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Tag` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(64) NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `useCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Tag_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Article` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sourceId` INTEGER NOT NULL,
    `url` VARCHAR(768) NOT NULL,
    `urlHash` VARCHAR(64) NOT NULL,
    `clusterKey` VARCHAR(40) NULL,
    `title` VARCHAR(300) NOT NULL,
    `language` VARCHAR(8) NOT NULL DEFAULT 'en',
    `author` VARCHAR(120) NULL,
    `publishedAt` DATETIME(3) NOT NULL,
    `fetchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `categoryId` INTEGER NULL,
    `status` ENUM('INGESTED', 'ENRICHED', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'INGESTED',
    `importanceScore` DOUBLE NULL,
    `summaryShort` TEXT NULL,
    `contentExtract` MEDIUMTEXT NULL,
    `signals` JSON NULL,
    `topImageUrl` VARCHAR(768) NULL,
    `rejectionReason` VARCHAR(200) NULL,
    `statusChangedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Article_urlHash_key`(`urlHash`),
    INDEX `Article_status_categoryId_publishedAt_idx`(`status`, `categoryId`, `publishedAt` DESC),
    INDEX `Article_status_importanceScore_idx`(`status`, `importanceScore` DESC),
    INDEX `Article_clusterKey_publishedAt_idx`(`clusterKey`, `publishedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleTag` (
    `articleId` INTEGER NOT NULL,
    `tagId` INTEGER NOT NULL,

    INDEX `ArticleTag_tagId_idx`(`tagId`),
    PRIMARY KEY (`articleId`, `tagId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiAnalysis` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `articleId` INTEGER NOT NULL,
    `kind` ENUM('SUMMARY_SHORT', 'SUMMARY_POINTS', 'CLASSIFY', 'ENTITIES', 'BRIEF_DRAFT', 'TREND_NOTE') NOT NULL,
    `model` VARCHAR(64) NOT NULL,
    `promptVersion` VARCHAR(16) NOT NULL,
    `inputHash` VARCHAR(64) NOT NULL,
    `output` JSON NOT NULL,
    `tokensIn` INTEGER NOT NULL DEFAULT 0,
    `tokensOut` INTEGER NOT NULL DEFAULT 0,
    `costUsd` DOUBLE NULL,
    `latencyMs` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('OK', 'RETRIED', 'FAILED') NOT NULL DEFAULT 'OK',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiAnalysis_articleId_kind_createdAt_idx`(`articleId`, `kind`, `createdAt` DESC),
    INDEX `AiAnalysis_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Entity` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` ENUM('COMPANY', 'PERSON', 'TECH', 'PRODUCT', 'LAB') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `normalizedName` VARCHAR(120) NOT NULL,
    `aliases` JSON NULL,
    `description` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Entity_normalizedName_key`(`normalizedName`),
    INDEX `Entity_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleEntity` (
    `articleId` INTEGER NOT NULL,
    `entityId` INTEGER NOT NULL,
    `relevance` DOUBLE NOT NULL DEFAULT 0.5,
    `mentionCount` INTEGER NOT NULL DEFAULT 1,

    INDEX `ArticleEntity_entityId_idx`(`entityId`),
    PRIMARY KEY (`articleId`, `entityId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DailyBrief` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `briefDate` DATE NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `titleZh` VARCHAR(200) NULL,
    `titleEn` VARCHAR(200) NULL,
    `editorNote` TEXT NULL,
    `metricsSnapshot` JSON NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `publishedAt` DATETIME(3) NULL,
    `publishedByAdminId` INTEGER NULL,
    `publishedByAdminName` VARCHAR(64) NULL,

    UNIQUE INDEX `DailyBrief_briefDate_key`(`briefDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DailyBriefSection` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `briefId` INTEGER NOT NULL,
    `sectionOrder` INTEGER NOT NULL DEFAULT 0,
    `kind` ENUM('LEAD', 'CLUSTER', 'OBSERVATION', 'FORECAST', 'READING_LIST') NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `bodyMarkdown` TEXT NOT NULL,
    `articleRefs` JSON NULL,
    `aiGenerated` BOOLEAN NOT NULL DEFAULT false,

    INDEX `DailyBriefSection_briefId_sectionOrder_idx`(`briefId`, `sectionOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TrendSnapshot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `snapshotDate` DATE NOT NULL,
    `scope` ENUM('GLOBAL', 'CATEGORY') NOT NULL,
    `scopeKey` VARCHAR(48) NOT NULL,
    `score` DOUBLE NOT NULL,
    `delta` DOUBLE NULL,
    `components` JSON NULL,
    `formulaVersion` VARCHAR(16) NOT NULL,

    UNIQUE INDEX `TrendSnapshot_snapshotDate_scope_scopeKey_key`(`snapshotDate`, `scope`, `scopeKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TopicTrend` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `trendDate` DATE NOT NULL,
    `topicSlug` VARCHAR(64) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `score` DOUBLE NOT NULL,
    `delta` DOUBLE NULL,
    `articleCount` INTEGER NOT NULL DEFAULT 0,
    `momentum` DOUBLE NULL,

    INDEX `TopicTrend_trendDate_idx`(`trendDate`),
    UNIQUE INDEX `TopicTrend_trendDate_topicSlug_key`(`trendDate`, `topicSlug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IngestJob` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` ENUM('FETCH', 'DEDUP', 'ENRICH', 'SCORE', 'BRIEF', 'TREND', 'CLEANUP') NOT NULL,
    `status` ENUM('RUNNING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'RUNNING',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,
    `stats` JSON NULL,
    `error` TEXT NULL,
    `triggeredBy` VARCHAR(64) NOT NULL DEFAULT 'cron',

    INDEX `IngestJob_kind_status_startedAt_idx`(`kind`, `status`, `startedAt` DESC),
    INDEX `IngestJob_startedAt_idx`(`startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `HumanInsight` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `targetType` ENUM('ARTICLE', 'CATEGORY', 'BRIEF') NOT NULL,
    `targetId` INTEGER NOT NULL,
    `kind` ENUM('EDITOR_NOTE', 'EXPERT_TAKE', 'CORRECTION') NOT NULL,
    `bodyMarkdown` TEXT NOT NULL,
    `authorName` VARCHAR(64) NOT NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `HumanInsight_targetType_targetId_idx`(`targetType`, `targetId`),
    INDEX `HumanInsight_kind_isVisible_idx`(`kind`, `isVisible`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Source` ADD CONSTRAINT `Source_defaultCategoryId_fkey` FOREIGN KEY (`defaultCategoryId`) REFERENCES `Category`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_sourceId_fkey` FOREIGN KEY (`sourceId`) REFERENCES `Source`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleTag` ADD CONSTRAINT `ArticleTag_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleTag` ADD CONSTRAINT `ArticleTag_tagId_fkey` FOREIGN KEY (`tagId`) REFERENCES `Tag`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiAnalysis` ADD CONSTRAINT `AiAnalysis_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleEntity` ADD CONSTRAINT `ArticleEntity_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleEntity` ADD CONSTRAINT `ArticleEntity_entityId_fkey` FOREIGN KEY (`entityId`) REFERENCES `Entity`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DailyBriefSection` ADD CONSTRAINT `DailyBriefSection_briefId_fkey` FOREIGN KEY (`briefId`) REFERENCES `DailyBrief`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- FULLTEXT 索引（Prisma 不声明 MySQL FULLTEXT；DATABASE_DESIGN §5）
-- ngram 解析器覆盖 CJK 分词；搜索查询走参数化 MATCH...AGAINST
ALTER TABLE `Article`
  ADD FULLTEXT INDEX `ft_title_summary` (`title`, `summaryShort`) WITH PARSER ngram;

ALTER TABLE `Article`
  ADD FULLTEXT INDEX `ft_content` (`contentExtract`) WITH PARSER ngram;
