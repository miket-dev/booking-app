-- CreateEnum
CREATE TYPE "CancelledBy" AS ENUM ('CLIENT', 'OWNER');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "cancelledBy" "CancelledBy";
