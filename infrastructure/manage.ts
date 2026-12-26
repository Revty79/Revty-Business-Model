import { inventoryInspection } from './inventory-inspection.js'
import { ledgerInspection } from './ledger-inspection.js'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import pg from 'pg'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { identitySQL, localProfile, verifyIdentity, type Profile } from './local-db.js'

const [target, action, mode] = process.argv.slice(2)
if (target !== 'test' && target !== 'development') throw Error('Invalid database target')
if (
  !['init', 'migrate', 'reset', 'seed', 'run', 'demo'].includes(action) ||
  (['run', 'demo'].includes(action) && target !== 'test')
)
  throw Error('Invalid action')
const p = localProfile(target)
const { host, port, database, user, marker } = p
const env = { ...process.env, DATABASE_URL: p.url, NODE_ENV: target }
const connect = async (admin = false, db = database) => {
  const client = new pg.Client({
    host,
    port,
    database: db,
    user: admin ? 'revty' : user,
    password: admin ? process.env.POSTGRES_PASSWORD : p.password,
    connectionTimeoutMillis: 4000,
  })
  await client.connect()
  return client
}
async function provision() {
  const { POSTGRES_PASSWORD, INSPECT_PASSWORD, EDITOR_PASSWORD } = process.env
  if (
    ![POSTGRES_PASSWORD, INSPECT_PASSWORD, EDITOR_PASSWORD].every((v) => v && /^[a-f0-9]{64}$/.test(v))
  )
    throw Error('Missing local credentials')
  const bootstrap = await connect(true, 'postgres')
  try {
    await bootstrap.query('SELECT pg_advisory_lock(431702)')
    const { rows } = await bootstrap.query(
      "SELECT shobj_description(oid,'pg_database') AS marker,pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1",
      [database],
    )
    if (rows.length && (rows[0].marker !== marker || rows[0].owner !== 'revty'))
      throw Error('Refusing to adopt an existing unmarked database.')
    const roles = [
      [user, p.password],
      ['revty_inspect', INSPECT_PASSWORD],
    ]
    if (target === 'development') roles.push(['revty_editor', EDITOR_PASSWORD])
    for (const [role, secret] of roles) {
      const current = await bootstrap.query(
        "SELECT shobj_description(oid,'pg_authid') AS marker FROM pg_roles WHERE rolname=$1",
        [role],
      )
      const tag = 'revty-local:' + process.env.LOCAL_INSTANCE
      if (current.rows.length) {
        if (current.rows[0].marker !== tag) throw Error('Refusing to adopt an existing role.')
      } else {
        // All SQL identifiers come from the closed list above and credentials are validated hex.
        await bootstrap.query(
          `CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${secret}'; COMMENT ON ROLE ${role} IS '${tag}'`,
        )
      }
    }
    if (!rows.length) {
      await bootstrap.query('CREATE DATABASE ' + database)
      await bootstrap.query(`COMMENT ON DATABASE ${database} IS '${marker}'`)
    }
    await bootstrap.query(`REVOKE ALL ON DATABASE ${database} FROM PUBLIC;
     GRANT CONNECT,CREATE ON DATABASE ${database} TO ${user};
     GRANT CONNECT ON DATABASE ${database} TO revty_inspect`)
    if (target === 'development')
      await bootstrap.query('GRANT CONNECT ON DATABASE revty_development TO revty_editor')
    const setup = await connect(true)
    try {
      await setup.query(`REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO ${user}`)
    } finally {
      await setup.end()
    }
  } finally {
    await bootstrap.end()
  }
}
async function grantInspection(client: pg.Client) {
  const viewers = target === 'development' ? 'revty_inspect,revty_editor' : 'revty_inspect'
  await client.query(`CREATE SCHEMA IF NOT EXISTS inspection;
 CREATE OR REPLACE VIEW inspection."Partners" AS
   SELECT u.id,u.name,u.status,m.role,m."businessId",m."joinedAt",m.title,m."departedAt",m."onboardedAt" FROM "User" u JOIN "Membership" m ON m."userId"=u.id;
 CREATE OR REPLACE VIEW inspection."Invitations" AS
   SELECT id,"businessId","invitedBy","createdAt","expiresAt","acceptedAt",role,"revokedAt",
   CASE WHEN "acceptedAt" IS NOT NULL THEN 'Accepted' WHEN "revokedAt" IS NOT NULL THEN 'Revoked'
        WHEN "expiresAt"<=now() THEN 'Expired' ELSE 'Pending' END AS status FROM "Invitation";
 CREATE OR REPLACE VIEW inspection."MembershipHistory" AS SELECT * FROM "MembershipHistory";
 CREATE OR REPLACE VIEW inspection."Recommendations" AS
   SELECT id,"businessId","recommenderId",status,"createdAt","updatedAt","invitationId" FROM "Recommendation";
 CREATE OR REPLACE VIEW inspection."Acknowledgments" AS
   SELECT m."userId",m."onboardedAt",a."modelVersion",a."explanationVersion",a."acknowledgedAt"
   FROM "Membership" m LEFT JOIN "ModelAcknowledgment" a ON a."userId"=m."userId";
CREATE OR REPLACE VIEW inspection."PauseHistory" AS
 SELECT s.id AS "sessionId",to_timestamp(p.start/1000.0) AS "pauseStart",to_timestamp(p."end"/1000.0) AS "pauseEnd"
 FROM "WorkSession" s CROSS JOIN LATERAL jsonb_to_recordset(s.pauses) AS p(start bigint,"end" bigint);
CREATE OR REPLACE VIEW inspection."WorkingSessions" AS
 SELECT s.id,s."memberId",m."businessId",u.name,s."authorId",s.method,s.start,s."end",s.state,s.flag,s.version,
 CASE WHEN s.state='Accepted' THEN s.summary END AS "workSummary",
 CASE WHEN s.state='Accepted' THEN extract(epoch FROM s."end"-s.start)-
 coalesce((SELECT sum(extract(epoch FROM p."pauseEnd"-p."pauseStart")) FROM inspection."PauseHistory" p WHERE p."sessionId"=s.id),0) ELSE 0 END AS "acceptedSeconds"
 FROM "WorkSession" s JOIN "Membership" m ON m.id=s."memberId" JOIN "User" u ON u.id=m."userId";
CREATE OR REPLACE VIEW inspection."ClockHistory" AS
 SELECT "sessionId","actorId",action,at,threshold FROM "ClockEvent";
CREATE OR REPLACE VIEW inspection."WorkCategories" AS SELECT id,name,archived,"builtIn" FROM "WorkCategory";
CREATE OR REPLACE VIEW inspection."CompletedActivities" AS
 SELECT a."sessionId",a."categoryId",a.label,a.text FROM "WorkActivity" a JOIN "WorkSession" s ON s.id=a."sessionId"
 WHERE s.state='Accepted' AND a.done AND NOT a.removed;
CREATE OR REPLACE VIEW inspection."TimeCorrections" AS
 SELECT id,"sessionId","actorId",version,kind,state,"createdAt",
 to_timestamp((original->>'start')::numeric/1000) AS "originalStart",to_timestamp((original->>'end')::numeric/1000) AS "originalEnd",
 to_timestamp((proposed->>'start')::numeric/1000) AS "proposedStart",to_timestamp((proposed->>'end')::numeric/1000) AS "proposedEnd",
 (original->>'net')::numeric/1000 AS "originalSeconds",adjustment/1000 AS "adjustmentSeconds"
 FROM "TimeRequest";
CREATE OR REPLACE VIEW inspection."ApprovalHistory" AS
 SELECT d."requestId",r."sessionId",d."actorId",d.at,d.action,d.override FROM "TimeDecision" d JOIN "TimeRequest" r ON r.id=d."requestId";
CREATE OR REPLACE VIEW inspection."TimeConcerns" AS SELECT id,"sessionId",state,"createdAt" FROM "TimeDispute";
CREATE OR REPLACE VIEW inspection."TimeReviewers" AS
 SELECT r."memberId",u.name,r.enabled,u.status FROM "TimeReviewer" r JOIN "Membership" m ON m.id=r."memberId" JOIN "User" u ON u.id=m."userId";
CREATE OR REPLACE VIEW inspection."OwnerOverrides" AS
 SELECT d."requestId",r."sessionId",d."actorId",d.at,r."originalSeconds",r."adjustmentSeconds",d."changeId"
 FROM "TimeDecision" d JOIN inspection."TimeCorrections" r ON r.id=d."requestId" WHERE d.override;
CREATE OR REPLACE VIEW inspection."MonthlyParticipation" AS
 WITH parts AS (
 SELECT s.id,s."memberId",s.name,local_month::date AS month,
 greatest(s.start,local_month AT TIME ZONE b.timezone) AS lo,
 least(s."end",(local_month+interval '1 month') AT TIME ZONE b.timezone) AS hi
 FROM inspection."WorkingSessions" s JOIN "BusinessSettings" b ON s."businessId"=b."businessId"
 CROSS JOIN LATERAL generate_series(date_trunc('month',s.start AT TIME ZONE b.timezone),
 date_trunc('month',s."end" AT TIME ZONE b.timezone),interval '1 month') local_month WHERE s.state='Accepted'
 ), shares AS (
 SELECT month,"memberId",name,sum(extract(epoch FROM hi-lo)-
 coalesce((SELECT sum(greatest(0,extract(epoch FROM least(hi,p."pauseEnd")-greatest(lo,p."pauseStart"))))
 FROM inspection."PauseHistory" p WHERE p."sessionId"=parts.id),0)) AS seconds
 FROM parts WHERE hi>lo GROUP BY month,"memberId",name
 ), minutes AS (
 SELECT *,round(seconds/60) AS "acceptedMinutes" FROM shares)
 SELECT *,100*"acceptedMinutes"/nullif(sum("acceptedMinutes") OVER (PARTITION BY month),0) AS "confirmedPercent" FROM minutes;
CREATE OR REPLACE VIEW inspection."TaskList" AS
 SELECT t.id,t.title,t.kind,t.priority,c.name AS category,t.state,t.required,t.earliest,t.due,t."completedAt",t.review FROM "Task" t JOIN "WorkCategory" c ON c.id=t."categoryId" WHERE t.state<>'Draft';
CREATE OR REPLACE VIEW inspection."TaskAssignments" AS
 SELECT t.id,t.title,u.name,a.source,a.at,a."endedAt" FROM "TaskAssignment" a JOIN inspection."TaskList" t ON t.id=a."taskId" JOIN "User" u ON u.id=a."userId";
CREATE OR REPLACE VIEW inspection."ShiftTasks" AS
 SELECT t.id,t.title,s.title AS shift,s.id AS "shiftId",s.start,s."end",t.state FROM "Task" t JOIN "Shift" s ON s.id=t."shiftId" WHERE t.state<>'Draft';
CREATE OR REPLACE VIEW inspection."TaskChecklist" AS
 SELECT t.id,t.title,count(*) FILTER(WHERE i.required) AS required,count(i.at) FILTER(WHERE i.required) AS done,count(i.at) FILTER(WHERE NOT i.required) AS optional FROM "TaskItem" i JOIN inspection."TaskList" t ON t.id=i."taskId" GROUP BY t.id,t.title;
CREATE OR REPLACE VIEW inspection."TaskDependencies" AS
 SELECT t.id,t.title,p.title AS prerequisite,p.id AS "priorId",p.state AS progress,d.state AS requirement,d."decidedAt" FROM "TaskDependency" d JOIN inspection."TaskList" t ON t.id=d."taskId" JOIN inspection."TaskList" p ON p.id=d."priorId";
CREATE OR REPLACE VIEW inspection."TaskContributors" AS
 SELECT t.id,t.title,u.name AS actor,p.name AS recipient,r.kind,r.category,r.state,r.at,r."resolvedAt",d.name AS resolver FROM "TaskRecord" r JOIN inspection."TaskList" t ON t.id=r."taskId" JOIN "User" u ON u.id=r."actorId" LEFT JOIN "User" p ON p.id=r."recipientId" LEFT JOIN "User" d ON d.id=r."resolverId" WHERE r.kind IN ('Contribution','Attribution');
CREATE OR REPLACE VIEW inspection."TaskObstacles" AS
 SELECT t.id,t.title,u.name AS actor,p.name AS recipient,r.kind,r.category,r.state,r.at,r."resolvedAt",d.name AS resolver FROM "TaskRecord" r JOIN inspection."TaskList" t ON t.id=r."taskId" JOIN "User" u ON u.id=r."actorId" LEFT JOIN "User" p ON p.id=r."recipientId" LEFT JOIN "User" d ON d.id=r."resolverId" WHERE r.kind IN ('Block');
CREATE OR REPLACE VIEW inspection."TaskHandovers" AS
 SELECT t.id,t.title,u.name AS actor,p.name AS recipient,r.kind,r.category,r.state,r.at,r."resolvedAt",d.name AS resolver FROM "TaskRecord" r JOIN inspection."TaskList" t ON t.id=r."taskId" JOIN "User" u ON u.id=r."actorId" LEFT JOIN "User" p ON p.id=r."recipientId" LEFT JOIN "User" d ON d.id=r."resolverId" WHERE r.kind IN ('Handover');
CREATE OR REPLACE VIEW inspection."TaskVerification" AS
 SELECT t.id,t.title,u.name AS actor,p.name AS recipient,r.kind,r.category,r.state,r.at,r."resolvedAt",d.name AS resolver FROM "TaskRecord" r JOIN inspection."TaskList" t ON t.id=r."taskId" JOIN "User" u ON u.id=r."actorId" LEFT JOIN "User" p ON p.id=r."recipientId" LEFT JOIN "User" d ON d.id=r."resolverId" WHERE r.kind IN ('Verification','Exception');
CREATE OR REPLACE VIEW inspection."TaskCompletion" AS
 SELECT category,count(*) AS tasks,count(*) FILTER(WHERE state='Completed') AS completed,count(*) FILTER(WHERE state NOT IN ('Cancelled','Completed') AND due<now()) AS overdue FROM inspection."TaskList" GROUP BY category;
GRANT SELECT ON inspection."TaskList",inspection."TaskAssignments",inspection."ShiftTasks",inspection."TaskChecklist",inspection."TaskDependencies",inspection."TaskContributors",inspection."TaskObstacles",inspection."TaskHandovers",inspection."TaskVerification",inspection."TaskCompletion" TO ${viewers};
CREATE OR REPLACE VIEW inspection."ModelVersions" AS
 SELECT e.id,h.id AS model,e.number,e."createdAt",e.version,e.input->>'name' AS name,e.effective,e.published,h.archived,
 (e.input->'rate'->>'owner')::int AS owner_bp,(e.input->'rate'->>'growth')::int AS growth_bp
 FROM "Experiment" h JOIN "Edition" e ON h.id=e."experimentId" WHERE h.kind='Model';
CREATE OR REPLACE VIEW inspection."DistributionPercentages" AS
 SELECT id,number,name,owner_bp/100.0 AS ownership,growth_bp/100.0 AS growth,(10000-owner_bp-growth_bp)/100.0 AS workers FROM inspection."ModelVersions";
CREATE OR REPLACE VIEW inspection."AnnualScenarios" AS
 SELECT e.id,h.id AS scenario,e.number,e.version,e.input->>'name' AS name,(e.input->>'year')::int AS year,e."createdAt",h.archived,e."sourceId"
 FROM "Edition" e JOIN "Experiment" h ON h.id=e."experimentId" WHERE h.kind='Annual';
CREATE OR REPLACE VIEW inspection."MonthlyAllocations" AS
 WITH data AS (
 SELECT r."simulationId" AS id,r.number,r."engineVersion" AS version,r.input->>'month' AS period,r.input->'allocation' AS rate,r.results AS m
 FROM "SimulationRevision" r
 UNION ALL
 SELECT e.id,e.number,m->>'version',a.year::text||'-'||lpad(m->>'month',2,'0'),m->'rate',m
 FROM "Edition" e JOIN inspection."AnnualScenarios" a USING(id) CROSS JOIN LATERAL jsonb_array_elements(e.result->'months') m)
 SELECT id,number,version,period,rate->>'model' AS model_version,coalesce((rate->>'owner')::int,1000) AS owner_bp,coalesce((rate->>'growth')::int,2000) AS growth_bp,
 (m->>'revenue')::numeric AS "revenue",
 (m->>'expenses')::numeric AS "expenses",
 (m->>'profit')::numeric AS "profit",
 (m->>'distributable')::numeric AS "distributable",
 (m->>'owner')::numeric AS "owner",
 (m->>'reserve')::numeric AS "reserve",
 (m->>'pool')::numeric AS "pool",
 (m->>'distributed')::numeric AS "distributed",
 (m->>'undistributed')::numeric AS "undistributed",
 (m->>'minutes')::numeric AS "minutes" FROM data;
CREATE OR REPLACE VIEW inspection."AnnualParticipation" AS
 SELECT e.id,p->>'id' AS participant,p->>'name' AS name,p->>'role' AS role,(p->>'minutes')::numeric AS "minutes",
 (p->>'participation')::numeric AS "participation",
 (p->>'monthly')::numeric AS "monthly",
 (p->>'surplus')::numeric AS "surplus",
 (p->>'ownership')::numeric AS "ownership",
 (p->>'labor')::numeric AS "labor",
 (p->>'combined')::numeric AS "combined",
 (p->>'hourly')::numeric AS "hourly",
 (p->>'withSurplus')::numeric AS "withSurplus"
 FROM "Edition" e CROSS JOIN LATERAL jsonb_array_elements(e.result->'statements') p;
CREATE OR REPLACE VIEW inspection."SurplusDistributions" AS
 SELECT id,participant,name,minutes,participation AS participation_bp,surplus FROM inspection."AnnualParticipation";
CREATE OR REPLACE VIEW inspection."ReserveMovements" AS
 SELECT e.id,(m->>'month')::numeric AS "month",
 (m->>'start')::numeric AS "start",
 (m->>'reserve')::numeric AS "reserve",
 (m->>'added')::numeric AS "added",
 (m->>'removed')::numeric AS "removed",
 (m->>'growth')::numeric AS "growth",
 (m->>'emergency')::numeric AS "emergency",
 (m->>'committed')::numeric AS "committed",
 (m->>'cancelled')::numeric AS "cancelled",
 (m->>'settlement')::numeric AS "settlement",
 (m->>'unpaid')::numeric AS "unpaid",
 (m->>'due')::numeric AS "due",
 (m->>'unfunded')::numeric AS "unfunded",
 (m->>'end')::numeric AS "end",
 (m->>'free')::numeric AS "free",
 (m->>'loss')::numeric AS "loss" FROM "Edition" e CROSS JOIN LATERAL jsonb_array_elements(e.result->'months') m;
CREATE OR REPLACE VIEW inspection."RetentionCalculations" AS
 SELECT e.id,e.input->'retention'->>'method' AS method,e.input->'retention'->>'percent' AS retention_bp,e.input->'retention'->>'months' AS months,
 (e.result->>'prior')::numeric AS "prior",
 (e.result->>'release')::numeric AS "release",
 (e.result->>'base')::numeric AS "base",
 (e.result->>'average')::numeric AS "average",
 (e.result->>'target')::numeric AS "target",
 (e.result->>'needed')::numeric AS "needed",
 (e.result->>'extra')::numeric AS "extra",
 (e.result->>'protectionGap')::numeric AS "protectionGap",
 (e.result->>'protectedClosing')::numeric AS "protectedClosing",
 (e.result->>'eligible')::numeric AS "eligible"
 FROM "Edition" e JOIN inspection."AnnualScenarios" a USING(id);
CREATE OR REPLACE VIEW inspection."UndistributedFunds" AS
 SELECT e.id,(e.result->>'undistributed')::numeric AS "undistributed",
 (e.result->>'pending')::numeric AS "pending",
 (e.result->>'held')::numeric AS "held",
 (e.result->>'freeClosing')::numeric AS "freeClosing" FROM "Edition" e JOIN inspection."AnnualScenarios" a USING(id);
CREATE OR REPLACE VIEW inspection."FinancialReconciliation" AS
 SELECT e.id,(e.result->>'revenue')::numeric AS "revenue",
 (e.result->>'expenses')::numeric AS "expenses",
 (e.result->>'profit')::numeric AS "profit",
 (e.result->>'distributable')::numeric AS "distributable",
 (e.result->>'loss')::numeric AS "loss",
 (e.result->>'owner')::numeric AS "owner",
 (e.result->>'pool')::numeric AS "pool",
 (e.result->>'monthly')::numeric AS "monthly",
 (e.result->>'undistributed')::numeric AS "undistributed",
 (e.result->>'reserve')::numeric AS "reserve",
 (e.result->>'opening')::numeric AS "opening",
 (e.result->>'prior')::numeric AS "prior",
 (e.result->>'release')::numeric AS "release",
 (e.result->>'added')::numeric AS "added",
 (e.result->>'growth')::numeric AS "growth",
 (e.result->>'emergency')::numeric AS "emergency",
 (e.result->>'settled')::numeric AS "settled",
 (e.result->>'removed')::numeric AS "removed",
 (e.result->>'protectedClosing')::numeric AS "protectedClosing",
 (e.result->>'surplus')::numeric AS "surplus",
 (e.result->>'pending')::numeric AS "pending",
 (e.result->>'closing')::numeric AS "closing",
 (e.result->>'shortfall')::numeric AS "shortfall",
 (e.result->>'commitmentGap')::numeric AS "commitmentGap",
 (e.result->>'protectionGap')::numeric AS "protectionGap",
 (e.result->>'unfunded')::numeric AS "unfunded",
 (e.result->>'fromProfit')::numeric AS "fromProfit",
 (e.result->>'priorSurplus')::numeric AS "priorSurplus"
 FROM "Edition" e JOIN inspection."AnnualScenarios" a USING(id);
GRANT SELECT ON inspection."ModelVersions",inspection."DistributionPercentages",inspection."MonthlyAllocations",inspection."AnnualScenarios",inspection."AnnualParticipation",inspection."SurplusDistributions",inspection."ReserveMovements",inspection."RetentionCalculations",inspection."UndistributedFunds",inspection."FinancialReconciliation" TO ${viewers};
CREATE OR REPLACE VIEW inspection."Suggestions" AS
 SELECT i.id,u.name AS author,i."submittedAt",i.state,r.number,r.data->>'title' AS title,r.data->>'categoryName' AS category
 FROM "Idea" i JOIN "User" u ON u.id=i."authorId" JOIN "IdeaRevision" r ON r."ideaId"=i.id
 WHERE i.kind='Suggestion' AND r.published;
CREATE OR REPLACE VIEW inspection."ProposalVersions" AS
 SELECT i.id,u.name AS author,i."submittedAt",i.state,r.id AS revision,r.number,r.data->>'title' AS title,r.data->>'templateName' AS template,r.at
 FROM "Idea" i JOIN "User" u ON u.id=i."authorId" JOIN "IdeaRevision" r ON r."ideaId"=i.id
 WHERE i.kind='Proposal' AND r.published;
CREATE OR REPLACE VIEW inspection."Contributions" AS
 SELECT e."ideaId",e.number,e.kind,e.state,u.name AS actor,e.at
 FROM "IdeaEvent" e JOIN "User" u ON e."actorId"=u.id JOIN "Idea" i ON i.id=e."ideaId"
 WHERE i."submittedAt" IS NOT NULL AND e.scope='Team';
CREATE OR REPLACE VIEW inspection."BallotStatus" AS
 SELECT b.id,p.title,p.id AS proposal,p.number,b.title AS ballot,b.opens,b.closes,b.ended,b.state
 FROM "AdvisoryBallot" b JOIN inspection."ProposalVersions" p ON p.revision=b."revisionId";
CREATE OR REPLACE VIEW inspection."EligibilityCounts" AS
 SELECT b.id,b.title,count(e."userId") AS eligible FROM inspection."BallotStatus" b
 LEFT JOIN "Elector" e ON b.id=e."ballotId" WHERE b.state<>'Scheduled' GROUP BY b.id,b.title;
CREATE OR REPLACE VIEW inspection."BallotResults" AS
 SELECT b.id,b.title,q.label,(b.result->'counts'->>(q.position-1)::int)::int AS votes,(b.result->>'total')::int AS cast_count,
 (b.result->>'absent')::int AS nonparticipation,(b.result->>'eligible')::int AS eligible
 FROM "AdvisoryBallot" b CROSS JOIN LATERAL unnest(b.choices) WITH ORDINALITY q(label,position) WHERE b.state='Closed';
CREATE OR REPLACE VIEW inspection."OwnerDecisions" AS
 SELECT "ideaId",number,state,actor,at FROM inspection."Contributions" WHERE kind='Decision';
CREATE OR REPLACE VIEW inspection."ImplementationProgress" AS
 SELECT a."ideaId",a.number,a."taskId",t.title,t.state FROM "IdeaTask" a JOIN "Task" t ON t.id=a."taskId" WHERE t.state<>'Draft';
CREATE OR REPLACE VIEW inspection."HistoricalOutcomes" AS
 SELECT "ideaId",number,state,actor,at FROM inspection."Contributions" WHERE kind='Outcome';
GRANT SELECT ON inspection."Suggestions",inspection."ProposalVersions",inspection."Contributions",inspection."BallotStatus",inspection."BallotResults",inspection."EligibilityCounts",inspection."OwnerDecisions",inspection."ImplementationProgress",inspection."HistoricalOutcomes" TO ${viewers};
CREATE OR REPLACE VIEW inspection."KnowledgeCategories" AS
 SELECT unnest(ARRAY['Getting Started','General Operations','Administration','Customer Service','Safety','Equipment','Training','Business Policies','Troubleshooting','Frequently Asked Questions','Other']) AS name,false AS retired
 UNION ALL SELECT name,retired FROM "LearningCategory";
CREATE OR REPLACE VIEW inspection."PublishedVersions" AS
 SELECT v.id,v."itemId",i.kind,v.number,v.data->>'title' AS title,v.data->>'category' AS category,v.effective,v.change
 FROM "LearningRevision" v JOIN "LearningItem" i ON v."itemId"=i.id
 WHERE NOT i.archived AND v.stage='Published' AND v.effective<=now() AND v.data->>'restricted'='false'
 AND (SELECT h.data->>'restricted' FROM "LearningRevision" h WHERE h."itemId"=i.id AND h.stage='Published' AND h.effective<=now() ORDER BY h.number DESC LIMIT 1)='false';
CREATE OR REPLACE VIEW inspection."ProcedureLinks" AS
 SELECT p.title,p.number,t.title AS responsibility,'Task' AS kind FROM "Task" t JOIN inspection."PublishedVersions" p ON p.id::text=t.details->>'procedure' WHERE t.state<>'Draft'
 UNION ALL SELECT p.title,p.number,s.title,'Shift' FROM "Shift" s JOIN inspection."PublishedVersions" p ON p.id::text=s.details->>'procedure' WHERE s.state<>'Draft';
CREATE OR REPLACE VIEW inspection."CourseModules" AS
 SELECT p.title,p.number,m.ordinality AS position,m.value->>'title' AS module,jsonb_array_length(m.value->'questions') AS questions
 FROM inspection."PublishedVersions" p JOIN "LearningRevision" r ON r.id=p.id CROSS JOIN LATERAL jsonb_array_elements(r.data->'modules') WITH ORDINALITY m WHERE p.kind='Course';
CREATE OR REPLACE VIEW inspection."LearningPrerequisites" AS
 SELECT p.title,p.number,q.title AS prerequisite FROM inspection."PublishedVersions" p JOIN "LearningRevision" r ON r.id=p.id
 CROSS JOIN LATERAL jsonb_array_elements_text(r.data->'prerequisites') k
 JOIN (SELECT DISTINCT ON ("itemId") * FROM inspection."PublishedVersions" ORDER BY "itemId",number DESC) q ON q."itemId"::text=k.value;
CREATE OR REPLACE VIEW inspection."EnrollmentProgress" AS
 SELECT p.title,p.number,count(*) FILTER(WHERE e.kind='Enrollment') AS enrollments,count(*) FILTER(WHERE e.kind='Module') AS modules,count(*) FILTER(WHERE e.kind='Completion') AS completions FROM inspection."PublishedVersions" p JOIN "LearningRecord" e ON p.id=e."revisionId" WHERE p.kind='Course' GROUP BY p.id,p.title,p.number;
CREATE OR REPLACE VIEW inspection."QualificationDefinitions" AS
 SELECT p."itemId",p.title,p.number,r.data->>'credential' AS kind,r.data->>'renew' AS renewal_days FROM inspection."PublishedVersions" p JOIN "LearningRevision" r ON p.id=r.id WHERE p.kind='Qualification';
CREATE OR REPLACE VIEW inspection."QualificationValidity" AS
 SELECT DISTINCT ON (p."itemId",e."userId") p.title,p.number,u.name,e.effective,e.until,
 CASE WHEN e.state='Qualified' AND e.until<=now() THEN 'Expired' WHEN e.effective>now() THEN 'Not effective' ELSE e.state END AS recorded_status
 FROM "LearningRecord" e JOIN inspection."PublishedVersions" p ON p.id=e."revisionId" JOIN "User" u ON u.id=e."userId" WHERE e.kind='Credential' ORDER BY p."itemId",e."userId",e.sequence DESC;
CREATE OR REPLACE VIEW inspection."ShiftRequirements" AS
 SELECT t.id,t.title,t.details->'access'->'required' AS required,t.details->'access'->'any' AS alternatives,t.details->'access'->'preferred' AS preferred,
 jsonb_array_length(t.details->'access'->'positions') AS specific_positions
 FROM "Shift" t WHERE t.state<>'Draft' AND t.details ? 'access';
CREATE OR REPLACE VIEW inspection."TaskRequirements" AS
 SELECT t.id,t.title,t.details->'access'->'required' AS required,t.details->'access'->'any' AS alternatives,t.details->'access'->'preferred' AS preferred,
 jsonb_array_length(t.details->'access'->'positions') AS specific_positions
 FROM "Task" t WHERE t.state<>'Draft' AND t.details ? 'access';
CREATE OR REPLACE VIEW inspection."UpcomingExpirations" AS
 SELECT * FROM inspection."QualificationValidity" WHERE until>now() AND until<=now()+interval '60 days' AND recorded_status='Qualified';
CREATE OR REPLACE VIEW inspection."TaskRestorations" AS
 SELECT s.title,e.at,e.snapshot->>'mode' AS selection,jsonb_array_length(e.snapshot->'restored') AS restored,jsonb_array_length(e.snapshot->'excluded') AS excluded
 FROM "ScheduleEvent" e JOIN "Shift" s ON s.id=e."targetId" WHERE e.action='RESPONSIBILITIES_REVIEWED';
GRANT SELECT ON inspection."KnowledgeCategories",inspection."PublishedVersions",inspection."ProcedureLinks",inspection."CourseModules",inspection."LearningPrerequisites",inspection."EnrollmentProgress",inspection."QualificationDefinitions",inspection."QualificationValidity",inspection."ShiftRequirements",inspection."TaskRequirements",inspection."UpcomingExpirations",inspection."TaskRestorations" TO ${viewers};
CREATE OR REPLACE VIEW inspection."ConversationCounts" AS
 SELECT kind,count(*) AS conversations FROM "ChatRoom" GROUP BY kind;
CREATE OR REPLACE VIEW inspection."ConversationMetadata" AS
 SELECT r.id,r.kind,r."shiftId",r."createdAt",count(m.id) AS messages,min(m."createdAt") AS first_post,max(m."createdAt") AS latest_post,
 count(*) FILTER(WHERE m."removedAt" IS NOT NULL) AS removed
 FROM "ChatRoom" r LEFT JOIN "ChatMessage" m ON m."roomId"=r.id GROUP BY r.id;
CREATE OR REPLACE VIEW inspection."ConversationMembership" AS
 SELECT m."roomId",r.kind,m."userId",m.admin,m."leftAt" IS NULL AS active FROM "ChatMember" m JOIN "ChatRoom" r ON r.id=m."roomId";
CREATE OR REPLACE VIEW inspection."AnnouncementCounts" AS
 SELECT m.id,m."roomId",m.version,n.priority,n."requiresAck",n."expiresAt",count(a."userId") AS acknowledgments
 FROM "ChatAnnouncement" n JOIN "ChatMessage" m ON m.id=n."messageId" LEFT JOIN "ChatReceipt" a ON a."messageId"=m.id AND a.version=m.version
 GROUP BY m.id,n.id;
CREATE OR REPLACE VIEW inspection."ModerationCounts" AS SELECT status,count(*) AS reports FROM "ChatReport" GROUP BY status;
CREATE OR REPLACE VIEW inspection."MessageNotifications" AS
 SELECT read,count(*) AS notifications,max(at) AS latest FROM "TimeNotice"
 WHERE event LIKE 'chat/%' OR event LIKE 'moderation/%' GROUP BY read;
GRANT SELECT ON inspection."ConversationCounts",inspection."ConversationMetadata",inspection."ConversationMembership",inspection."AnnouncementCounts",inspection."ModerationCounts",inspection."MessageNotifications" TO ${viewers};
CREATE OR REPLACE VIEW inspection."ShiftSchedule" AS
 SELECT s.id,s.title,s.start,s."end",s.state,u.name AS creator,s.details->>'location' AS location,
 s.details->>'mode' AS mode,s.details->'labels' AS categories,s.minimum,s.capacity,s.opens,s.deadline,s."seriesId",s.ordinal,s."publishedAt",
 (s.capacity-(SELECT count(*) FROM "ShiftAssignment" a WHERE a."shiftId"=s.id AND a.state='Claimed')) AS vacant
 FROM "Shift" s JOIN "Membership" m ON s."creatorId"=m.id JOIN "User" u ON m."userId"=u.id;
CREATE OR REPLACE VIEW inspection."PublishedShifts" AS SELECT * FROM inspection."ShiftSchedule" WHERE state='Published';
CREATE OR REPLACE VIEW inspection."AvailablePositions" AS
 SELECT id,title,start,"end",vacant,vacant*extract(epoch FROM "end"-greatest(now(),start))/3600 AS "remainingHours"
 FROM inspection."PublishedShifts" WHERE vacant>0 AND "end">now() AND (opens IS NULL OR opens<=now()) AND (deadline IS NULL OR deadline>now());
CREATE OR REPLACE VIEW inspection."RecurringShifts" AS SELECT id,anchor->>'title' AS title,zone,rule,cursor FROM "ShiftSeries";
CREATE OR REPLACE VIEW inspection."Assignments" AS
 SELECT a.id,s.title,a."shiftId",a.slot,u.name,a.state,a."claimedAt",a."closedAt",a.start,a."end",a.late,a.remaining,a.resolution
 FROM "ShiftAssignment" a JOIN "Shift" s ON a."shiftId"=s.id JOIN "Membership" m ON m.id=a."memberId" JOIN "User" u ON u.id=m."userId";
CREATE OR REPLACE VIEW inspection."ExchangeHistory" AS
 SELECT e.id,a.title,a.name AS sender,u.name AS recipient,b.title AS swap,e.state,e."createdAt",e."decidedAt"
 FROM "ShiftExchange" e JOIN inspection."Assignments" a ON a.id=e."offeredId" LEFT JOIN inspection."Assignments" b ON b.id=e."swapId"
 LEFT JOIN "Membership" m ON m.id=e."receiverId" LEFT JOIN "User" u ON u.id=m."userId";
CREATE OR REPLACE VIEW inspection."AdditionalShifts" AS
 SELECT r.id,u.name,r.state,r."shiftId",r."createdAt",to_timestamp((r.data->>'start')::bigint/1000.0) AS start,
 to_timestamp((r.data->>'end')::bigint/1000.0) AS "end" FROM "ShiftProposal" r JOIN "Membership" m ON m.id=r."memberId" JOIN "User" u ON u.id=m."userId";
CREATE OR REPLACE VIEW inspection."ShiftTime" AS
 SELECT w."assignmentId",s.id,s.name,s.state,s.start,s."end",w.variance,w.marker,w."continuedAt",w."reportedEnd",s."acceptedSeconds",
 extract(epoch FROM coalesce(s."end",now())-s.start)-coalesce((SELECT sum(extract(epoch FROM coalesce(p."pauseEnd",now())-p."pauseStart")) FROM inspection."PauseHistory" p WHERE p."sessionId"=s.id),0) AS "recordedSeconds"
 FROM "ShiftWork" w JOIN inspection."WorkingSessions" s ON s.id=w."sessionId";
CREATE OR REPLACE VIEW inspection."Attendance" AS
 SELECT a.id,a.title,a.name,a.state,a.resolution,extract(epoch FROM a."end"-a.start) AS "scheduledSeconds",
 coalesce(sum(t."recordedSeconds"),0) AS "rawSeconds",coalesce(sum(t."acceptedSeconds"),0) AS "acceptedSeconds",
 min(t.start)-a.start AS arrival,max(t."end")-a."end" AS departure
 FROM inspection."Assignments" a LEFT JOIN inspection."ShiftTime" t ON t."assignmentId"=a.id AND t.state NOT IN ('Voided','Rejected')
 GROUP BY a.id,a.title,a.name,a.state,a.resolution,a.start,a."end";
CREATE OR REPLACE VIEW inspection."ScheduleHistory" AS
 SELECT e.id,e.at,e.action,u.name,e."targetId" FROM "ScheduleEvent" e JOIN "Membership" m ON m.id=e."actorId" JOIN "User" u ON u.id=m."userId";
GRANT SELECT ON inspection."ShiftSchedule",inspection."PublishedShifts",inspection."AvailablePositions",inspection."RecurringShifts",inspection."Assignments",inspection."ExchangeHistory",inspection."AdditionalShifts",inspection."ShiftTime",inspection."Attendance",inspection."ScheduleHistory" TO ${viewers};
GRANT SELECT ON inspection."WorkingSessions",inspection."PauseHistory",inspection."WorkCategories",inspection."CompletedActivities",inspection."TimeCorrections",inspection."ApprovalHistory",inspection."TimeConcerns",inspection."TimeReviewers",inspection."OwnerOverrides",inspection."MonthlyParticipation",inspection."ClockHistory" TO ${viewers};
 GRANT USAGE ON SCHEMA public,inspection TO ${viewers};
 CREATE OR REPLACE VIEW inspection."SimulatedParticipants" AS
   SELECT r."simulationId",r.number,p.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'participants') AS p(id text, name text, role text, minutes integer);
 CREATE OR REPLACE VIEW inspection."SimulatedRevenue" AS
   SELECT r."simulationId",r.number,e.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'revenue') AS e(id text, description text, amount numeric);
 CREATE OR REPLACE VIEW inspection."SimulatedExpenses" AS
   SELECT r."simulationId",r.number,e.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'expenses') AS e(id text, category text, description text, amount numeric);
 CREATE OR REPLACE VIEW inspection."SimulatedDistributions" AS
   SELECT r."simulationId",r.number, p.id,p.name,p.role,p.minutes,p.labor AS labor_cents,
     p.ownership AS ownership_cents,p.combined AS combined_cents,p.participation AS participation_bps
   FROM "SimulationRevision" r CROSS JOIN LATERAL jsonb_to_recordset(r.results->'participants')
   AS p(id text,name text,role text,minutes integer,labor numeric,ownership numeric,combined numeric,participation numeric);
 GRANT SELECT ON inspection."MembershipHistory",inspection."Recommendations",inspection."Acknowledgments","Business","BusinessSettings","Membership","AuditEvent",inspection."Partners",inspection."Invitations",
   "Simulation","SimulationRevision",inspection."SimulatedParticipants",inspection."SimulatedRevenue",
   inspection."SimulatedExpenses",inspection."SimulatedDistributions" TO ${viewers};`)
  await client.query(ledgerInspection(viewers))
  await client.query(inventoryInspection(viewers))
  if (target === 'development') {
    await client.query(`GRANT UPDATE(name) ON "Business" TO revty_editor;
  CREATE OR REPLACE FUNCTION inspection.log_editor() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
    BEGIN
      INSERT INTO public."AuditEvent" (id,"businessId",action,"targetType","targetId",changes)
      VALUES(gen_random_uuid(),NEW.id,'SETTINGS_CHANGED','Business',NEW.id,
       jsonb_build_object('databaseRole',session_user,'from',OLD.name,'to',NEW.name));
      RETURN NEW;
    END; $$;
    CREATE OR REPLACE TRIGGER editor_change AFTER UPDATE OF name ON "Business"
    FOR EACH ROW WHEN (current_user = 'revty_editor' AND OLD.name IS DISTINCT FROM NEW.name)
    EXECUTE FUNCTION inspection.log_editor();`)
  }
}
function run(args: string[], variables: NodeJS.ProcessEnv = env) {
  const result = spawnSync(process.execPath, args, {
    env: variables,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(args[0] + ' exited with ' + (result.status ?? result.signal))
}
async function verify(client: pg.Client, profile: Profile) {
  verifyIdentity(profile, (await client.query(identitySQL)).rows[0])
}
async function reset(client: pg.Client) {
  if (p.target === 'development') {
    const prompt = createInterface({ input: process.stdin, output: process.stdout })
    try {
      const answer = await prompt.question(
        'This erases ALL development data. Type RESET revty_development to confirm: ',
      )
      if (answer !== 'RESET revty_development') throw Error('Reset cancelled. No data was changed.')
    } finally {
      prompt.close()
    }
  }
  await verify(client, p)
  await client.query(
    'BEGIN; DROP SCHEMA IF EXISTS inspection CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public; REVOKE ALL ON SCHEMA public FROM PUBLIC; COMMIT',
  )
}
async function migrate(client: pg.Client) {
  run(['node_modules/prisma/build/index.js', 'migrate', 'deploy'])
  await grantInspection(client)
}
async function execute() {
  if (action === 'init') await provision()
  const client = await connect()
  try {
    await verify(client, p)
    if (!(await client.query('SELECT pg_try_advisory_lock(431703) AS acquired')).rows[0].acquired)
      throw Error('Database management already in progress.')
    if (action === 'demo') {
      const port = Number(process.env.TEST_PORT ?? 4397)
      if (
        !Number.isInteger(port) ||
        port < 1024 ||
        port > 65535 ||
        [process.env.APP_PORT, process.env.API_PORT, process.env.DB_PORT].map(Number).includes(port)
      )
        throw Error('Refused. Choose a separate TEST_PORT.')
      if (!existsSync('dist/apps/api/src/server.js') || !existsSync('apps/web/dist/index.html'))
        throw Error('Refused. Run npm run build before starting the demo.')
      await new Promise<void>((resolve, reject) => {
        const server = createServer()
        server.once('error', () =>
          reject(
            new Error('Refused. Demo port in use. Stop any other demo or choose a different TEST_PORT.'),
          ),
        )
        server.listen(port, '127.0.0.1', () => server.close(() => resolve()))
      })
      const prompt = createInterface({ input: process.stdin, output: process.stdout })
      try {
        if (
          (await prompt.question(
            'Replace disposable revty_test with fictional demo records? Type DEMO revty_test to proceed: ',
          )) !== 'DEMO revty_test'
        )
          throw Error('Refused. Demo cancelled. No data changed.')
      } finally {
        prompt.close()
      }
      await verify(client, p)
      await reset(client)
      await migrate(client)
      run(['--import', 'tsx', 'apps/api/src/seed.ts'])
      console.log(
        'Fictional test workspace only. Keep this terminal open. Press Ctrl+C to stop the demo.',
      )
      // Keep the server and management lock in one process through Ctrl+C.
      Object.assign(process.env, {
        DATABASE_URL: p.url,
        NODE_ENV: 'test',
        REVTY_DEMO: '1',
        APP_PORT: String(port),
        APP_ORIGIN: 'http://127.0.0.1:' + port,
        BIND_HOST: '127.0.0.1',
      })
      await import(pathToFileURL('dist/apps/api/src/server.js').href)
      await new Promise<void>((resolve) => {
        process.once('SIGINT', () => resolve())
        process.once('SIGTERM', () => resolve())
      })
    } else if (action === 'run') {
      if (!['all', 'api', 'browser'].includes(mode)) throw Error('Invalid test suite')
      const testPort = process.env.TEST_PORT ?? '4397'
      const testEnv = {
        ...env,
        APP_PORT: testPort,
        APP_ORIGIN: 'http://127.0.0.1:' + testPort,
        BIND_HOST: '127.0.0.1',
      }
      for (const suite of mode === 'all' ? ['api', 'browser'] : [mode]) {
        await reset(client)
        await migrate(client)
        run(
          suite === 'api'
            ? ['node_modules/vitest/vitest.mjs', 'run']
            : ['node_modules/@playwright/test/cli.js', 'test'],
          testEnv,
        )
      }
    } else if (action === 'seed') {
      run(['--import', 'tsx', 'apps/api/src/seed.ts'])
    } else {
      if (action === 'reset') await reset(client)
      await migrate(client)
    }
    console.log(database + ' ' + action + ' complete.')
  } finally {
    await client.end()
  }
}
execute().catch((e) => {
  // Never print connection URLs, SQL strings or authentication parameters.
  console.error(
    e instanceof Error &&
      ['Refus', 'Reset', 'Database management', 'node_modules', '--import'].some((v) =>
        e.message.startsWith(v),
      )
      ? e.message
      : 'Local database operation failed. Check the database service, configuration and migrations. ' +
          (e.code ?? ''),
  )
  process.exitCode = 1
})
