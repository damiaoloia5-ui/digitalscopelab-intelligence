-- M4 Knowledge Graph：EntityRelation + RelationKind

CREATE TABLE `EntityRelation` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `fromEntityId` INTEGER NOT NULL,
  `toEntityId` INTEGER NOT NULL,
  `kind` ENUM('develops', 'uses', 'competes', 'based_on', 'related_to') NOT NULL,
  `confidence` DOUBLE NOT NULL DEFAULT 1,
  `source` VARCHAR(16) NOT NULL DEFAULT 'SEED',
  `evidenceArticleId` INTEGER NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

ALTER TABLE `EntityRelation`
  ADD CONSTRAINT `EntityRelation_fromEntityId_fkey` FOREIGN KEY (`fromEntityId`) REFERENCES `Entity`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `EntityRelation_toEntityId_fkey` FOREIGN KEY (`toEntityId`) REFERENCES `Entity`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX `EntityRelation_fromEntityId_toEntityId_kind_key` ON `EntityRelation`(`fromEntityId`, `toEntityId`, `kind`);
CREATE INDEX `EntityRelation_toEntityId_idx` ON `EntityRelation`(`toEntityId`);
