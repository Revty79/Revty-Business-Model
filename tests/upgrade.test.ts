import { it, expect } from 'vitest'
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { localProfile, verifyIdentity, identitySQL } from '../infrastructure/local-db.js'

it('upgrades a populated Pass 2 schema with no change to accounts, original invitation, history or revisions', async () => {
  const p = localProfile('test', true)
  const c = new pg.Client({ connectionString: p.url })
  const migrate = (folder: string) =>
    c.query(
      readFileSync('apps/api/prisma/migrations/' + folder + '/migration.sql', 'utf8')
        .replace(/^BEGIN;\s*/, '')
        .replace(/COMMIT;\s*$/, ''),
    )
  await c.connect()
  try {
    verifyIdentity(p, (await c.query(identitySQL)).rows[0])
    await c.query('BEGIN; CREATE SCHEMA upgrade_fixture; SET LOCAL search_path TO upgrade_fixture')
    await migrate('20261222000000_foundation')
    await migrate('20261222010000_simulations')
    await c.query(`
    INSERT INTO "Business" (id,name) VALUES (gen_random_uuid(),'Fictional studio');
    INSERT INTO "User" (id,name,email,"passwordHash") VALUES(gen_random_uuid(),'Studio owner','owner@example.test',gen_random_uuid()::text);
    INSERT INTO "Membership" (id,"businessId","userId",role) SELECT gen_random_uuid(),b.id,u.id,'OWNER' FROM "Business" b,"User" u;
    INSERT INTO "Invitation" (id,"businessId","invitedBy",email,digest,"expiresAt") SELECT gen_random_uuid(),"businessId","userId",'guest@example.test',gen_random_uuid()::text,now()+interval '1 day' FROM "Membership";
    INSERT INTO "AuditEvent" (id,"businessId","actorId",action,"targetType","targetId",changes) SELECT gen_random_uuid(),"businessId","userId",'ACCOUNT_CREATED','User',"userId",'{}' FROM "Membership";
    INSERT INTO "Simulation" (id,"businessId","creatorId",name,"updatedAt") SELECT gen_random_uuid(),"businessId","userId",'Original',now() FROM "Membership";
    INSERT INTO "SimulationRevision" ("simulationId",number,"creatorId","engineVersion",input,results) SELECT id,1,"creatorId",'1.0.0','{}','{"version":"1.0.0"}' FROM "Simulation";
  `)
    const original = async () =>
      (
        await c.query(`SELECT to_jsonb(u) u, m.id,m.role,m."joinedAt",m."userId",m."businessId",
   i.id invitation,i.digest,i."expiresAt",to_jsonb(a) a,to_jsonb(s) s,to_jsonb(r) r
   FROM "User" u,"Membership" m,"Invitation" i,"AuditEvent" a,"Simulation" s,"SimulationRevision" r`)
      ).rows
    const before = await original()
    await migrate('20261222020000_partners')
    expect(await original()).toEqual(before)
    expect((await c.query('SELECT role FROM "Invitation"')).rows).toEqual([{ role: 'PARTNER' }])
    expect((await c.query('SELECT "onboardedAt" FROM "Membership"')).rows).toEqual([
      { onboardedAt: null },
    ])
    expect((await c.query('SELECT action FROM "MembershipHistory"')).rows).toEqual([
      { action: 'ACCOUNT_CREATED' },
    ])
    expect((await c.query('SELECT * FROM "ModelAcknowledgment"')).rows).toEqual([])
    await c.query(`INSERT INTO "PartnerProfile"("userId","firstName","lastName") SELECT id,'Morgan','Studio' FROM "User";
      INSERT INTO "ModelAcknowledgment"(id,"userId","modelVersion","explanationVersion") SELECT gen_random_uuid(),id,'1.0','1.0' FROM "User";
      SET LOCAL search_path TO upgrade_fixture,public`)
    const profiles = async () =>
      (
        await c.query(
          `SELECT to_jsonb(p) profile,to_jsonb(h) history,to_jsonb(a) review FROM "PartnerProfile" p,"MembershipHistory" h,"ModelAcknowledgment" a`,
        )
      ).rows
    const previous = await profiles()
    expect(previous).toHaveLength(1)
    await migrate('20261222030000_timekeeping')
    expect(await original()).toEqual(before)
    expect(await profiles()).toEqual(previous)
    expect((await c.query('SELECT * FROM "WorkSession"')).rows).toHaveLength(0)
    expect((await c.query('SELECT * FROM "WorkCategory"')).rows).toHaveLength(8)
    await c.query(
      `INSERT INTO "WorkSession"(id,"memberId","authorId",start) SELECT gen_random_uuid(),id,"userId",now() FROM "Membership"`,
    )
    const sessions = async () => (await c.query('SELECT to_jsonb(s) FROM "WorkSession" s')).rows
    const existing = await sessions()
    await migrate('20261222040000_scheduling')
    expect(await sessions()).toEqual(existing)
    expect(await profiles()).toEqual(previous)
    expect(await original()).toEqual(before)
    expect((await c.query('SELECT * FROM "ShiftWork"')).rows).toHaveLength(0)
    await c.query(
      `INSERT INTO "Shift" (id,"creatorId",state,title,details,start,"end",minimum,capacity) SELECT gen_random_uuid(),id,'Draft','Preserved','{}',now(),now()+interval '1 hour',1,1 FROM "Membership"`,
    )
    const old = await c.query('SELECT to_jsonb(s) FROM "Shift" s')
    await migrate('20261222050000_messaging')
    await c.query(`INSERT INTO "ChatRoom" (id,"businessId",kind,title,canonical) SELECT gen_random_uuid(),id,'General','General','general' FROM "Business";
    INSERT INTO "ChatMessage" (id,"roomId","authorId",kind,body) SELECT gen_random_uuid(),r.id,m."userId",'Text','Fictional team note' FROM "ChatRoom" r,"Membership" m`)
    const posts = await c.query('SELECT to_jsonb(p) FROM "ChatMessage" p')
    await migrate('20261223060000_tasks')
    expect((await c.query('SELECT to_jsonb(p) FROM "ChatMessage" p')).rows).toEqual(posts.rows)
    await c.query(
      `INSERT INTO "Task" (id,"businessId","creatorId","categoryId",title,details,kind,state,priority,capacity,required) SELECT gen_random_uuid(),"businessId","userId",(SELECT id FROM "WorkCategory" LIMIT 1),'Studio task','{}','Available','Open','Normal',1,true FROM "Membership"`,
    )
    const beforeTasks = await c.query('SELECT to_jsonb(t) FROM "Task" t')
    await migrate('20261224060000_training')
    await c.query(
      `INSERT INTO "LearningItem"(id,"businessId",kind) SELECT gen_random_uuid(),id,'Qualification' FROM "Business"`,
    )
    const priorLearning = await c.query('SELECT to_jsonb(l) FROM "LearningItem" l')
    await migrate('20261224070000_decisions')
    await migrate('20261224071000_membership_clock')
    await migrate('20261224080000_financial_models')
    await migrate('20261225070000_ledger')
    await migrate('20261226070000_resources')
    expect((await c.query('SELECT * FROM "ResourceEvent"')).rowCount).toBe(0)
    expect((await c.query('SELECT * FROM "FinanceEvent"')).rowCount).toBe(0)
    expect((await c.query('SELECT * FROM "Edition"')).rowCount).toBe(0)
    expect((await c.query('SELECT to_jsonb(l) FROM "LearningItem" l')).rows).toEqual(priorLearning.rows)
    expect((await c.query('SELECT * FROM "Selection"')).rowCount).toBe(0)
    expect((await c.query('SELECT to_jsonb(t) FROM "Task" t')).rows).toEqual(beforeTasks.rows)
    expect((await c.query('SELECT * FROM "LearningRecord"')).rowCount).toBe(0)
    expect((await c.query('SELECT to_jsonb(s) FROM "Shift" s')).rows).toEqual(old.rows)
    expect(await sessions()).toEqual(existing)
    expect(await original()).toEqual(before)
    expect(await profiles()).toEqual(previous)
    await expect(
      c.query(
        `INSERT INTO "WorkSession"(id,"memberId","authorId",start) SELECT gen_random_uuid(),id,"userId",now() FROM "Membership"`,
      ),
    ).rejects.toMatchObject({ code: expect.stringMatching(/23505|23P01/) })
  } finally {
    await c.query('ROLLBACK')
    await c.end()
  }
})
