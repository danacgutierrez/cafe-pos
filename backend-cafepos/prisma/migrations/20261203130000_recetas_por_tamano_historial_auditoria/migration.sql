-- Administración A3: la receta puede tener cantidades por tamaño.
-- idSize = NULL es la receta base; con valor, aplica a ese SIZE.
ALTER TABLE `recipe_items`
    ADD COLUMN `idSize` INTEGER NULL;
CREATE INDEX `recipe_items_idSize_idx` ON `recipe_items`(`idSize`);

-- Administración A5: historial de órdenes por sucursal y bitácora real.
ALTER TABLE `orders`
    ADD COLUMN `idLocation` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `origin` VARCHAR(20) NOT NULL DEFAULT 'APP_PICKUP',
    ADD COLUMN `arrivedAt` DATETIME(3) NULL,
    ADD COLUMN `createdBy` VARCHAR(100) NULL,
    ADD COLUMN `rejectionReason` VARCHAR(20) NULL,
    ADD COLUMN `rejectionMessage` TEXT NULL,
    ADD COLUMN `rejectionAt` DATETIME(3) NULL,
    ADD COLUMN `rejectedBy` VARCHAR(100) NULL;
CREATE INDEX `orders_idLocation_idx` ON `orders`(`idLocation`);
CREATE INDEX `orders_createdAt_idx` ON `orders`(`createdAt`);
ALTER TABLE `orders` ADD CONSTRAINT `orders_idLocation_fkey`
    FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cada transición de estado deja una fila inmutable (RN-49/RN-50).
CREATE TABLE `order_status_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `idOrder` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `by` VARCHAR(100) NULL,
    `note` TEXT NULL,

    PRIMARY KEY (`id`),
    INDEX `order_status_history_idOrder_idx` (`idOrder`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_idOrder_fkey`
    FOREIGN KEY (`idOrder`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Bitácora del panel: auditoría de acciones sensibles (RN-49).
CREATE TABLE `audit_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `idUser` INTEGER NULL,
    `userName` VARCHAR(120) NOT NULL,
    `userRole` VARCHAR(20) NOT NULL,
    `module` VARCHAR(20) NOT NULL,
    `action` VARCHAR(150) NOT NULL,
    `reference` VARCHAR(150) NOT NULL,
    `details` TEXT NULL,
    `idLocation` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`),
    INDEX `audit_log_idLocation_idx` (`idLocation`),
    INDEX `audit_log_at_idx` (`at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_idLocation_fkey`
    FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
