// Inspection is a projection. Never expose raw resource data or supporting text.
const views = {
  ResourceHistory: `SELECT sequence,id,kind,at,"actorId","resourceId","sourceId","financeId",origin,destination,units/1000000::numeric quantity,cents FROM "ResourceEvent"`,
  EquipmentInventory: `SELECT a.id,a.data->>'code' code,a.data->>'ownership' ownership,
 coalesce((SELECT e.data->>'name' FROM "ResourceEvent" e WHERE e."resourceId"=a.id AND e.kind='Edit record' AND e.data?'name' ORDER BY sequence DESC LIMIT 1),a.data->>'name') equipment,
 coalesce((SELECT e.data->>'condition' FROM "ResourceEvent" e WHERE e."resourceId"=a.id AND e.data?'condition' ORDER BY sequence DESC LIMIT 1),a.data->>'condition') condition,
 EXISTS(SELECT FROM "ResourceEvent" e WHERE e."resourceId"=a.id AND kind='Retire') retired FROM "ResourceEvent" a WHERE kind='Equipment'`,
  CheckoutHistory: `SELECT r.*,e.data->>'person' custodian,e.data->>'condition' condition FROM inspection."ResourceHistory" r JOIN "ResourceEvent" e USING(id) WHERE r.kind IN ('Checkout','Use reservation','Accept custody','Return','Confirm loss')`,
  EquipmentCustody: `SELECT * FROM (SELECT DISTINCT ON ("resourceId") * FROM inspection."CheckoutHistory" ORDER BY "resourceId",sequence DESC) h WHERE kind NOT IN ('Return','Confirm loss')`,
  InventoryMovements: `SELECT * FROM inspection."ResourceHistory" WHERE origin IS NOT NULL OR destination IS NOT NULL`,
  ResourceReservations: `SELECT h.*, (e.data->>'place')::uuid location, to_timestamp((e.data->>'start')::numeric/1000) starts,to_timestamp((e.data->>'end')::numeric/1000) ends,
 CASE WHEN (e.data->>'end')::bigint>1000*extract(epoch from now()) AND bool_or(c.kind='Approve reservation') AND NOT bool_or(c.kind IN ('Use reservation','Release reservation'))
 THEN h.quantity-coalesce(sum(c.units) FILTER(WHERE c.kind='Consume reserved' AND NOT EXISTS(SELECT FROM "ResourceEvent" undo WHERE undo."sourceId"=c.id AND undo.kind='Reverse movement')),0)/1000000 ELSE 0 END reserved
 FROM inspection."ResourceHistory" h JOIN "ResourceEvent" e USING(id) LEFT JOIN "ResourceEvent" c ON c."sourceId"=e.id WHERE h.kind='Request reservation'
 GROUP BY e.id,h.id,h.sequence,h.kind,h.at,h."actorId",h."resourceId",h."sourceId",h."financeId",h.origin,h.destination,h.quantity,h.cents`,
  LocationBalances: `WITH legs AS (
 SELECT "resourceId",destination location,quantity physical,0 restricted,0 reserved FROM inspection."InventoryMovements" WHERE destination IS NOT NULL
 UNION ALL SELECT "resourceId",origin,-quantity,0,0 FROM inspection."InventoryMovements" WHERE origin IS NOT NULL
 UNION ALL SELECT "resourceId",(data->>'place')::uuid,0,CASE WHEN kind='Restrict stock' THEN units ELSE -units END/1000000::numeric,0 FROM "ResourceEvent" WHERE kind IN ('Restrict stock','Release stock')
 UNION ALL SELECT "resourceId",location,0,0,reserved FROM inspection."ResourceReservations" WHERE location IS NOT NULL)
 SELECT a.id,a.data->>'code' code,a.data->>'unit' unit,l.id location,l.data->>'name' location_label,coalesce(sum(physical),0) on_hand,coalesce(sum(reserved),0) reserved,coalesce(sum(restricted),0) restricted,coalesce(sum(physical-restricted-reserved),0) unreserved,
 coalesce((SELECT e.data->>'expiry' FROM "ResourceEvent" e WHERE e."resourceId"=a.id AND e.kind='Edit record' AND e.data?'expiry' ORDER BY sequence DESC LIMIT 1),a.data->>'expiry')::date < (now() AT TIME ZONE bs.timezone)::date expired
 FROM "ResourceEvent" a JOIN "BusinessSettings" bs ON bs."businessId"=a."businessId" JOIN "ResourceEvent" l ON l."businessId"=a."businessId" AND l.kind='Location'
 LEFT JOIN legs g ON g."resourceId"=a.id AND g.location=l.id WHERE a.kind IN ('Material','Product') GROUP BY a.id,l.id,bs.timezone`,
  InventoryQuantities: `SELECT id,code,unit,sum(on_hand) on_hand,sum(reserved) reserved,sum(restricted) restricted,sum(CASE WHEN expired THEN 0 ELSE unreserved END) available FROM inspection."LocationBalances" GROUP BY 1,2,3`,
  PurchaseAllocations: `SELECT * FROM inspection."ResourceHistory" WHERE kind IN ('Allocate','Unlink')`,
  AcquisitionReferences: `SELECT * FROM inspection."ResourceHistory" WHERE "financeId" IS NOT NULL`,
  PurchaseReconciliation: `WITH funding AS (SELECT j.id,j.debit,j.cents original,CASE WHEN j.reversed THEN 0 ELSE j.cents-coalesce((SELECT sum(r.cents) FROM inspection."Journal" r WHERE r."sourceId"=j.id AND r.kind='Supplier refund' AND NOT r.reversed),0) END eligible,
 coalesce((SELECT sum(p.cents) FROM inspection."PurchaseAllocations" p WHERE p."financeId"=j.id),0) allocated,
 EXISTS(SELECT FROM "ResourceEvent" r WHERE r.kind='Review funding' AND r."financeId"=j.id AND NOT EXISTS(SELECT FROM "ResourceEvent" c WHERE c."sourceId"=r.id AND c.kind='Reconcile funding')) review
 FROM inspection."Journal" j WHERE j.kind<>'Reverse' AND j.debit IN ('Equipment','Expenses','Growth spending','Emergency spending')) SELECT *,eligible-allocated remaining FROM funding`,
  MaintenanceHistory: `SELECT * FROM inspection."ResourceHistory" WHERE kind IN ('Schedule service','Start service','Finish service','Cancel service','Record usage','Return to service')`,
  StockCountAdjustments: `SELECT h.*,e.data->>'recorded' recorded,e.data->>'quantity' observed,e.data->>'variance' variance,e.data->>'cutoff' cutoff FROM inspection."ResourceHistory" h JOIN "ResourceEvent" e USING(id) WHERE h.kind IN ('Count line','Count reading','Submit count','Request recount','Approve count')`,
  ResourceShortages: `SELECT r."resourceId",r.sequence,r.data->>'task' task,r.data->>'shift' shift_id,r.units/1000000::numeric required,CASE WHEN r.data?'place' THEN (CASE WHEN l.expired THEN 0 ELSE l.unreserved END) ELSE q.available END available,r.data->>'shortage' reported_shortage,r.kind
 FROM "ResourceEvent" r LEFT JOIN inspection."InventoryQuantities" q ON r."resourceId"=q.id LEFT JOIN inspection."LocationBalances" l ON l.id=q.id AND l.location=(r.data->>'place')::uuid WHERE r.kind IN ('Requirement','Block task')`,
}
export function inventoryInspection(viewers: string) {
  return Object.entries(views)
    .map(
      ([name, sql]) =>
        'CREATE OR REPLACE VIEW inspection."' +
        name +
        '" AS ' +
        sql +
        '; GRANT SELECT ON inspection."' +
        name +
        '" TO ' +
        viewers +
        ';',
    )
    .join('\n')
}
