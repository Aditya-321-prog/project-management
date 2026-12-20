// ==========================================================
// ProjectMember me { project, user } ko UNIQUE banana - EK BAAR chalana hai
//
//   npm run migrate:unique-members            -> asli migration
//   npm run migrate:unique-members -- --dry   -> sirf dikhao kya hoga, kuch badlo mat
//
// Kyun: { project, user } par index pehle se tha par unique nahi tha.
// MongoDB same keys wale index ke options (unique) badalne nahi deta,
// isliye purana index drop karke naya unique index banana padta hai.
//
// DB me pehle se duplicate memberships hon to unique index ban hi nahi sakta.
// Tab script unhe dikha ke ruk jaati hai - kuch delete NAHI karti.
// Dobara chalane me koi nuksaan nahi (index unique ho chuka ho to kuch nahi karti).
// ==========================================================
import "dotenv/config";
import mongoose from "mongoose";
import { ProjectMember } from "../models/projectmember.models.js";

const DRY = process.argv.includes("--dry");
const KEY = { project: 1, user: 1 };

const isProjectUserIndex = (index) =>
  Object.keys(index.key).length === 2 &&
  index.key.project === 1 &&
  index.key.user === 1;

const listIndexes = async () => {
  try {
    return await ProjectMember.collection.indexes();
  } catch (error) {
    // Naye / khaali DB me collection hi nahi hota
    if (error?.codeName === "NamespaceNotFound") return [];
    throw error;
  }
};

const run = async () => {
  // autoIndex band - warna model load hote hi Mongoose khud unique index
  // banane ki koshish karta aur purane index se takra jaata
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
  console.log(
    `MongoDB connected: ${mongoose.connection.name}${DRY ? "  [DRY RUN]" : ""}`,
  );

  // 1. Duplicate memberships dhoondo
  const duplicates = await ProjectMember.aggregate([
    {
      $group: {
        _id: { project: "$project", user: "$user" },
        count: { $sum: 1 },
        members: {
          $push: { _id: "$_id", role: "$role", createdAt: "$createdAt" },
        },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  if (duplicates.length > 0) {
    console.log(`\n${duplicates.length} duplicate membership mili. Pehle inhe theek karo:`);
    for (const dup of duplicates) {
      console.log(`- project ${dup._id.project}, user ${dup._id.user}`);
      for (const m of dup.members) {
        console.log(`    _id ${m._id}  role=${m.role}  createdAt=${m.createdAt?.toISOString?.()}`);
      }
    }
    console.log(
      "\nHar pair me ek record rakho (admin wala ho to wahi), baaki delete karo, phir script dobara chalao.",
    );
    process.exitCode = 1;
    return;
  }
  console.log("Duplicate memberships: 0");

  // 2. Abhi ka index dekho
  const current = (await listIndexes()).find(isProjectUserIndex);

  if (current?.unique) {
    console.log(`Index "${current.name}" pehle se unique hai - kuch karne ki zaroorat nahi.`);
    return;
  }

  console.log(
    current
      ? `Index "${current.name}" unique nahi hai -> drop karke unique banega`
      : "{ project, user } index nahi mila -> naya unique index banega",
  );

  if (DRY) {
    console.log("--dry: kuch nahi badla.");
    return;
  }

  // 3. Purana drop karo, naya unique banao
  if (current) await ProjectMember.collection.dropIndex(current.name);

  try {
    await ProjectMember.collection.createIndex(KEY, { unique: true });
  } catch (error) {
    // Beech me koi duplicate aa gaya to bina index ke mat chhodo - purana wapas banao
    console.error("Unique index nahi bana:", error.message);
    await ProjectMember.collection.createIndex(KEY);
    console.error("Purana (non-unique) index wapas bana diya. Duplicates check karke dobara chalao.");
    process.exitCode = 1;
    return;
  }

  const after = (await listIndexes()).find(isProjectUserIndex);
  console.log(`Ho gaya: "${after.name}" unique=${after.unique === true}`);
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
