UPDATE locations
SET address = 'Av. Miguel Alemán 500, Centro'
WHERE id = 1;

INSERT INTO locations (id, name, address)
VALUES (2, 'Sucursal Norte', 'Blvd. Rodolfo Elías Calles 1200');

INSERT INTO ingredient_stocks (idIngredient, idLocation, stock, minStock)
SELECT id, 2, 0, 0
FROM ingredients;