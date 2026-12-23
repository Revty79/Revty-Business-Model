BEGIN;

-- CreateTable
CREATE TABLE "Simulation" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Simulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimulationRevision" (
    "simulationId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "creatorId" UUID NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "results" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimulationRevision_pkey" PRIMARY KEY ("simulationId","number")
);

-- CreateIndex
CREATE INDEX "Simulation_businessId_archivedAt_updatedAt_idx" ON "Simulation"("businessId", "archivedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "Simulation_creatorId_idx" ON "Simulation"("creatorId");

-- CreateIndex
CREATE INDEX "SimulationRevision_creatorId_createdAt_idx" ON "SimulationRevision"("creatorId", "createdAt");

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimulationRevision" ADD CONSTRAINT "SimulationRevision_simulationId_fkey" FOREIGN KEY ("simulationId") REFERENCES "Simulation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimulationRevision" ADD CONSTRAINT "SimulationRevision_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Simulation" ADD CONSTRAINT "simulation_positive_revision" CHECK ("revision" > 0);
ALTER TABLE "SimulationRevision" ADD CONSTRAINT "simulation_snapshot" CHECK (
    "number" > 0 AND jsonb_typeof("input") = 'object' AND jsonb_typeof("results") = 'object'
    AND "results" ? 'version' AND "engineVersion" = "results"->>'version'
);
CREATE FUNCTION protect_simulation_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Saved simulation revisions are immutable';
END;
$$;
CREATE TRIGGER simulation_revision_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON "SimulationRevision"
FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();

COMMIT;
