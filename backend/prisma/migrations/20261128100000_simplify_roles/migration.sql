-- Update any users with legacy 'AGM' or 'DGM' roles to 'MANAGER'
UPDATE "User"
SET "role" = 'MANAGER'::"Role"
WHERE "role"::text IN ('AGM', 'DGM');

-- Safely recreate Role enum with only ADMIN, MANAGER, EMPLOYEE
DO $$
BEGIN
    ALTER TYPE "Role" RENAME TO "Role_old";
    CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER', 'EMPLOYEE');
    ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role" USING ("role"::text::"Role");
    DROP TYPE "Role_old";
EXCEPTION
    WHEN duplicate_object THEN
        NULL;
    WHEN OTHERS THEN
        NULL;
END $$;
