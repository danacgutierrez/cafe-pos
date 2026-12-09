import { toOrderDto } from './order-response.dto';
import { Order } from '../dominio/entidades';

describe('DTO de pedidos del cliente móvil', () => {
  const base = { id: 1, idClient: 5, createdAt: new Date('2026-12-01T12:00:00Z'), orderDetails: [], total: 75 };
  it('expone la llegada persistida sin depender del estado local de la app', () => {
    const arrivedAt = new Date('2026-12-01T12:30:00Z');
    expect(toOrderDto({ ...base, arrivedAt } as Order).arrivedAt).toBe(arrivedAt.toISOString());
  });
  it('devuelve null cuando aún no se ha avisado llegada', () => {
    expect(toOrderDto(base as Order).arrivedAt).toBeNull();
  });
});
