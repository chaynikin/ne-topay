export const WB = 3
export const daySeconds = 300
export const shippingTime = 2 * daySeconds
export const pickupNotice = 'Заказ готов к выдаче в пункте выдачи!'

// Use the same delta as the campaign clock, including pace and fast forward.
export function advanceShipment(order, delta) {
  if (order?.shop !== WB || order.time <= 0) return false
  order.time = Math.max(0, order.time - delta)
  return order.time === 0
}

export function atPickup(player, buildings) {
  if (!player.out && player.zone !== 'street') return false
  const site = buildings.find((row) => row[0] === 'Wildberries')
  if (!site) return false
  const [, x, z, w, d] = site
  return Math.abs(player.x - x) < w / 2 + 3 && Math.abs(player.z - z) < d / 2 + 3
}
