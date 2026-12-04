



-- AlterTable
ALTER TABLE `ingredients` ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `unit` VARCHAR(5) NOT NULL DEFAULT 'g';

-- AlterTable
ALTER TABLE `inventory_movements` ADD COLUMN `idLocation` INTEGER NULL,
    ADD COLUMN `note` TEXT NULL;

-- AlterTable
ALTER TABLE `usuarios` ADD COLUMN `idLocation` INTEGER NULL;

-- CreateTable
CREATE TABLE `locations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `address` VARCHAR(255) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ingredient_stocks` (
    `idIngredient` INTEGER NOT NULL,
    `idLocation` INTEGER NOT NULL,
    `stock` DOUBLE NOT NULL DEFAULT 0,
    `minStock` DOUBLE NOT NULL DEFAULT 0,

    INDEX `ingredient_stocks_idLocation_idx`(`idLocation`),
    PRIMARY KEY (`idIngredient`, `idLocation`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;



-- AddForeignKey
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_idLocation_fkey` FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;



-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_idLocation_fkey` FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingredient_stocks` ADD CONSTRAINT `ingredient_stocks_idIngredient_fkey` FOREIGN KEY (`idIngredient`) REFERENCES `ingredients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingredient_stocks` ADD CONSTRAINT `ingredient_stocks_idLocation_fkey` FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Migracion de datos existentes

INSERT INTO `locations` (`id`, `name`, `address`)
VALUES (1, 'Sucursal Centro', 'Por definir');

UPDATE `ingredients`
SET `unit` = 'ml'
WHERE `name` = 'Leche';

UPDATE `ingredients`
SET `unit` = 'pz'
WHERE `name` = 'Vaso';

INSERT INTO `ingredient_stocks`
    (`idIngredient`, `idLocation`, `stock`, `minStock`)
SELECT `id`, 1, `stock`, `minStock`
FROM `ingredients`;

UPDATE `usuarios`
SET `idLocation` = 1
WHERE `rol` IN ('admin', 'staff');

UPDATE `inventory_movements`
SET `idLocation` = 1
WHERE `idLocation` IS NULL;

-- Estas tablas se crearon antes que locations. La sucursal 1 debe existir
-- antes de validar las órdenes históricas que reciben idLocation = 1.
ALTER TABLE `orders` ADD CONSTRAINT `orders_idLocation_fkey`
    FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_idLocation_fkey`
    FOREIGN KEY (`idLocation`) REFERENCES `locations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
