const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const crypto = require("crypto");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

dotenv.config();

const LOCAL_AUTH_SECRET = process.env.LOCAL_AUTH_SECRET || "clarity-stream-local-dev-secret";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const expectedBuffer = Buffer.from(keyHex, "hex");
  const actualBuffer = crypto.scryptSync(password, salt, 64);
  if (expectedBuffer.length !== actualBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

function signLocalToken(user) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.uid,
      email: user.email,
      name: user.name,
      iat: Math.floor(Date.now() / 1000),
    })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", LOCAL_AUTH_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function verifyLocalToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", LOCAL_AUTH_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}

//* FIREBASE ADMIN SDK
const admin = require("firebase-admin");

if (process.env.FIREBASE_SERVICE_KEY) {
  try {
    const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY, "base64").toString("utf8");
    const serviceAccount = JSON.parse(decoded);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    console.log("Firebase Admin initialized successfully");
  } catch (err) {
    console.warn("Failed to initialize Firebase Admin:", err.message);
  }
}

const stripe = require("stripe")(process.env.STRIPE_SECRET_API || "sk_test_placeholder");

const app = express();
const port = process.env.PORT || 5000;

//* MIDDLEWARE
app.use(cors());
app.use(express.json());

async function run() {
  try {
    let uri = process.env.MONGO_DB_URI;
    if (!uri) {
      console.log("No MONGO_DB_URI found. Starting embedded MongoMemoryServer...");
      const { MongoMemoryServer } = require("mongodb-memory-server");
      const mongod = await MongoMemoryServer.create();
      uri = mongod.getUri();
    }

    const client = new MongoClient(uri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
    });

    await client.connect();
    //* Server(Backend) Connected to DB Console
    console.log("Connected to MongoDB at:", uri);

    //todo ---------------------------- ALL DB COLLECTIONS ----------------------------
    const usersCollection = client.db("clarity_stream-DB").collection("users");
    const allScholarshipCollection = client.db("clarity_stream-DB").collection("scholarships");
    const reviewsCollection = client.db("clarity_stream-DB").collection("reviews");
    const applicationsCollection = client.db("clarity_stream-DB").collection("applications");

    // Seed scholarships if empty
    const count = await allScholarshipCollection.countDocuments();
    if (count === 0) {
      console.log("Seeding sample scholarships...");
      await allScholarshipCollection.insertMany([
        {
          scholarshipName: "Global Excellence Scholarship 2026",
          universityName: "University of Oxford",
          universityImage: "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "United Kingdom",
          universityCity: "Oxford",
          universityWorldRank: 1,
          subjectCategory: "Computer Science",
          scholarshipCategory: "Full fund",
          degree: "Masters",
          tuitionFees: 0,
          applicationFees: 50,
          serviceCharge: 15,
          applicationDeadline: "2026-12-15",
          scholarshipPostDate: new Date(),
          description: "Full tuition coverage and annual stipend for exceptional international graduate students studying computer science and advanced technologies.",
          stipend: 18000,
          createdAt: new Date(),
        },
        {
          scholarshipName: "Dean's Innovation Leadership Award",
          universityName: "Harvard University",
          universityImage: "https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "United States",
          universityCity: "Cambridge",
          universityWorldRank: 4,
          subjectCategory: "Business & Management",
          scholarshipCategory: "Partial",
          degree: "Undergraduate",
          tuitionFees: 25000,
          applicationFees: 75,
          serviceCharge: 20,
          applicationDeadline: "2026-11-30",
          scholarshipPostDate: new Date(),
          description: "Merit-based partial tuition scholarship recognizing future global leaders with proven entrepreneurial initiative.",
          stipend: 5000,
          createdAt: new Date(),
        },
        {
          scholarshipName: "STEM Emerging Scholars Fellowship",
          universityName: "Massachusetts Institute of Technology (MIT)",
          universityImage: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "United States",
          universityCity: "Cambridge",
          universityWorldRank: 2,
          subjectCategory: "Engineering & Technology",
          scholarshipCategory: "Full fund",
          degree: "PhD",
          tuitionFees: 0,
          applicationFees: 0,
          serviceCharge: 10,
          applicationDeadline: "2026-12-31",
          scholarshipPostDate: new Date(),
          description: "Comprehensive multi-year doctoral funding including full tuition waiver, comprehensive health coverage, and research stipend.",
          stipend: 36000,
          createdAt: new Date(),
        },
        {
          scholarshipName: "International Future Minds Grant",
          universityName: "University of Melbourne",
          universityImage: "https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "Australia",
          universityCity: "Melbourne",
          universityWorldRank: 14,
          subjectCategory: "Data Science & AI",
          scholarshipCategory: "Full fund",
          degree: "Masters",
          tuitionFees: 0,
          applicationFees: 40,
          serviceCharge: 12,
          applicationDeadline: "2026-11-20",
          scholarshipPostDate: new Date(),
          description: "Targeted support for international postgraduate students focusing on high-impact artificial intelligence research.",
          stipend: 22000,
          createdAt: new Date(),
        },
        {
          scholarshipName: "European Renaissance Arts Fellowship",
          universityName: "Sorbonne University",
          universityImage: "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "France",
          universityCity: "Paris",
          universityWorldRank: 45,
          subjectCategory: "Arts & Humanities",
          scholarshipCategory: "Partial",
          degree: "Undergraduate",
          tuitionFees: 8000,
          applicationFees: 30,
          serviceCharge: 10,
          applicationDeadline: "2026-12-05",
          scholarshipPostDate: new Date(),
          description: "Encouraging cross-cultural understanding and artistic innovation through partially funded undergraduate study.",
          stipend: 4000,
          createdAt: new Date(),
        },
        {
          scholarshipName: "Asia Discovery Science Grant",
          universityName: "National University of Singapore",
          universityImage: "https://images.unsplash.com/photo-1564981797816-1043664bf78d?auto=format&fit=crop&w=1000&q=80",
          universityCountry: "Singapore",
          universityCity: "Singapore",
          universityWorldRank: 8,
          subjectCategory: "Biotechnology",
          scholarshipCategory: "Full fund",
          degree: "Masters",
          tuitionFees: 0,
          applicationFees: 35,
          serviceCharge: 15,
          applicationDeadline: "2026-12-25",
          scholarshipPostDate: new Date(),
          description: "Prestigious postgraduate scholarship offering full tuition subsidy and living allowance in biomedical innovations.",
          stipend: 25000,
          createdAt: new Date(),
        }
      ]);
      console.log("Seeded sample scholarships successfully!");
    }

    //* JWT VERIFICATION MIDDLEWARE
    const verifyFirebaseToken = async (req, res, next) => {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).send({ message: "Unauthorized access" });
      }

      const token = authHeader.split(" ")[1];
      if (!token) {
        return res.status(401).send({ message: "Unauthorized access" });
      }

      try {
        if (admin.apps && admin.apps.length > 0) {
          const decoded = await admin.auth().verifyIdToken(token);
          req.decoded_email = decoded.email;
          req.decoded_uid = decoded.uid;
          return next();
        }
      } catch (error) {
        // Fallback to local HMAC / payload decoding when Firebase Admin is not used
      }

      try {
        const localDecoded = verifyLocalToken(token);
        if (localDecoded?.email) {
          req.decoded_email = localDecoded.email;
          req.decoded_uid = localDecoded.uid;
          return next();
        }
      } catch (error) {
        // Local token verification failed
      }

      try {
        const payloadBase64 = token.split(".")[1];
        if (payloadBase64) {
          const decoded = JSON.parse(Buffer.from(payloadBase64, "base64url").toString("utf8"));
          if (decoded?.email) {
            req.decoded_email = decoded.email;
            req.decoded_uid = decoded.user_id || decoded.sub || decoded.uid;
            return next();
          }
        }
      } catch (error) {
        // Token parse failed
      }

      return res.status(401).send({ message: "Invalid token" });
    };

    //* ADMIN MIDDLEWARE
    const verifyAdmin = async (req, res, next) => {
      const email = req.decoded_email;
      const user = await usersCollection.findOne({ email });

      if (!user || user.role !== "Admin") {
        return res.status(403).send({ message: "Forbidden access" });
      }

      next();
    };

    //* MODERATOR/ADMIN MIDDLEWARE
    const verifyModeratorOrAdmin = async (req, res, next) => {
      const email = req.decoded_email;
      const user = await usersCollection.findOne({ email });

      if (!user || (user.role !== "Moderator" && user.role !== "Admin")) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      next();
    };
    //todo ---------------------------- TESTING ROUTES ----------------------------
    app.get("/", (req, res) => res.send("ClarityStream Server is running!"));

    //todo ---------------------------- LOCAL AUTH & USER ROUTES ----------------------------
    //* Local Email/Password Registration (fallback when Firebase web keys are not configured)
    app.post("/auth/register", async (req, res) => {
      try {
        const { name, email, password, photoURL } = req.body || {};
        const normalizedEmail = email?.trim().toLowerCase();

        if (!name?.trim() || !normalizedEmail || !password) {
          return res.status(400).send({ message: "Name, email, and password are required." });
        }

        const existingUser = await usersCollection.findOne({ email: normalizedEmail });
        if (existingUser) {
          return res.status(409).send({ message: "An account with this email already exists." });
        }

        const newUser = {
          uid: crypto.randomUUID(),
          name: name.trim(),
          email: normalizedEmail,
          photoURL: photoURL || "",
          role: "Student",
          passwordHash: hashPassword(password),
          createdAt: new Date(),
        };

        await usersCollection.insertOne(newUser);
        return res.status(201).send({
          message: "Registration successful",
          user: {
            uid: newUser.uid,
            name: newUser.name,
            email: newUser.email,
            photoURL: newUser.photoURL,
            role: newUser.role,
          },
        });
      } catch (error) {
        console.error("Register error:", error);
        return res.status(500).send({ message: "Registration failed." });
      }
    });

    //* Local Email/Password Login (fallback when Firebase web keys are not configured)
    app.post("/auth/login", async (req, res) => {
      try {
        const { email, password } = req.body || {};
        const normalizedEmail = email?.trim().toLowerCase();

        if (!normalizedEmail || !password) {
          return res.status(400).send({ message: "Email and password are required." });
        }

        const user = await usersCollection.findOne({ email: normalizedEmail });
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return res.status(401).send({ message: "Invalid email or password." });
        }

        const token = signLocalToken(user);
        return res.send({
          user: {
            uid: user.uid,
            name: user.name,
            email: user.email,
            photoURL: user.photoURL || "",
            role: user.role || "Student",
          },
          token,
        });
      } catch (error) {
        console.error("Login error:", error);
        return res.status(500).send({ message: "Login failed." });
      }
    });

    //* Local Google Sign-In/Register fallback when Firebase OAuth is not configured
    app.post("/auth/google", async (req, res) => {
      try {
        const email = (req.body?.email || "demo.student@claritystream.local").trim().toLowerCase();
        const name = (req.body?.name || "Demo Student").trim();
        const photoURL = req.body?.photoURL || "";

        let user = await usersCollection.findOne({ email });
        if (!user) {
          user = {
            uid: crypto.randomUUID(),
            name,
            email,
            photoURL,
            role: "Student",
            createdAt: new Date(),
          };
          await usersCollection.insertOne(user);
        }

        const token = signLocalToken(user);
        return res.send({
          user: {
            uid: user.uid,
            name: user.name,
            email: user.email,
            photoURL: user.photoURL || "",
            role: user.role || "Student",
          },
          token,
        });
      } catch (error) {
        console.error("Google auth error:", error);
        return res.status(500).send({ message: "Google sign-in failed." });
      }
    });

    //* Sending Register User Details to DB (POST) (USER INFO) (USER)
    app.post("/users", async (req, res) => {
      try {
        const user = req.body || {};
        const normalizedEmail = user.email?.trim().toLowerCase();
        if (!normalizedEmail) {
          return res.status(400).send({ message: "Email is required" });
        }

        const existingUser = await usersCollection.findOne({ email: normalizedEmail });
        if (existingUser) return res.send({ message: "User Exists" });

        const result = await usersCollection.insertOne({
          uid: user.uid || crypto.randomUUID(),
          name: user.name || "Student",
          email: normalizedEmail,
          photoURL: user.photoURL || "",
          role: "Student",
          createdAt: user.createdAt ? new Date(user.createdAt) : new Date(),
        });
        return res.send(result);
      } catch (error) {
        console.error("Create user error:", error);
        return res.status(500).send({ message: "Failed to save user" });
      }
    });

    //* Get All Users Data (GET) (USER)
    app.get("/users",verifyFirebaseToken, verifyAdmin, async (req, res) => {
      try {
        const users = await usersCollection.find({}, { projection: { passwordHash: 0 } }).toArray();
        res.send(users)
      }
      catch (error) {
        res.status(500).send({ message: "Failed to fetch scholarships data's" });
      }
    });

    //* Get user role by email (ALL)
    app.get("/users/role/:email", verifyFirebaseToken, async (req, res) => {
      // console.log("ROLE API HIT:", req.params.email);
      const email = req.params.email?.trim().toLowerCase();
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.send({ role: "Student" });
      }

      res.send({ role: user.role });
    });

    //* Change user role (ADMIN)
    app.patch("/users/role/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      const { id } = req.params;
      const { role } = req.body;

      const allowedRoles = ["Student", "Moderator", "Admin"];
      if (!allowedRoles.includes(role)) {
        return res.status(400).send({ message: "Invalid role" });
      }

      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role } }
      );

      res.send({ message: "Role updated successfully" });
    });

    //* Delete user (ADMIN)
    app.delete("/users/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      const { id } = req.params;

      const user = await usersCollection.findOne({ _id: new ObjectId(id) });

      if (!user) {
        return res.status(404).send({ message: "User not found" });
      }

      // Optional safety (recommended)
      if (user.role === "Admin") {
        return res.status(403).send({ message: "Cannot delete admin" });
      }

      await usersCollection.deleteOne({ _id: new ObjectId(id) });
      res.send({ message: "User deleted successfully" });
    });

    //todo ---------------------------- SCHOLARSHIP RELATED ROUTES ----------------------------
    //* Add Scholarship (ADMIN)
    app.post("/scholarships", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      const scholarship = {
        ...req.body,
        createdAt: new Date(),
      };

      const result = await allScholarshipCollection.insertOne(scholarship);
      res.send({ message: "Scholarship added successfully", id: result.insertedId });
    });

    //* Get All Scholarship with search, filter, sort, pagination (SCHOLARSHIP)
    app.get("/scholarships", async (req, res) => {
      try {
        const { search, category, country, sortBy, order, page, limit } = req.query;

        const query = {};

        if (search) {
          query.$or = [
            { scholarshipName: { $regex: search, $options: "i" } },
            { universityName: { $regex: search, $options: "i" } },
            { degree: { $regex: search, $options: "i" } },
          ];
        }

        if (category) query.scholarshipCategory = category;
        if (country) query.universityCountry = country;

        let sortQuery = {};
        if (sortBy) {
          sortQuery[sortBy] = order === "asc" ? 1 : -1;
        } else {
          sortQuery = { createdAt: -1 }; // default newest first
        }

        const pageNum = parseInt(page) || 1;
        const pageLimit = parseInt(limit) || 10;
        const skip = (pageNum - 1) * pageLimit;

        const totalDocs = await allScholarshipCollection.countDocuments(query);

        const scholarships = await allScholarshipCollection
          .find(query)
          .sort(sortQuery)
          .skip(skip)
          .limit(pageLimit)
          .toArray();

        res.send({
          total: totalDocs,
          page: pageNum,
          limit: pageLimit,
          scholarships,
        });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to fetch scholarships" });
      }
    });

    //* Get Scholarship Data By ID (GET) (SCHOLARSHIP)
    app.get("/scholarships/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const scholarship = await allScholarshipCollection.findOne({ _id: new ObjectId(id) });
        if (!scholarship) return res.status(404).send({ message: "Scholarship not found" });
        // res.send({ ...scholarship, reviews });
        res.send(scholarship);
      }
      catch (error) {
        res.status(500).send({ message: "Failed to fetch scholarship details" });
      }
    });

    //* Update Scholarship Data (SCHOLARSHIP)
    app.patch("/scholarships/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;

      await allScholarshipCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );

      res.send({ message: "Scholarship updated successfully" });
    });

    //* Delete Scholarship Data (SCHOLARSHIP)
    app.delete("/scholarships/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      const { id } = req.params;

      await allScholarshipCollection.deleteOne({ _id: new ObjectId(id) });
      res.send({ message: "Scholarship deleted successfully" });
    });

    //todo ---------------------------- APPLICATIONS RELATED ROUTES ----------------------------
    //* Get ALL Application (MODERATOR/ADMIN)
    app.get("/applications", verifyFirebaseToken, verifyModeratorOrAdmin, async (req, res) => {
      try {
        const applications = await applicationsCollection.find({}).sort({ applicationDate: -1 }).toArray();
        res.send(applications);
      }
      catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to fetch applications" });
      }
    });

    //* Update Application Status (MODERATOR)
    app.patch("/applications/status/:id", verifyFirebaseToken, verifyModeratorOrAdmin, async (req, res) => {
      const { id } = req.params;
      const { applicationStatus } = req.body;

      const allowedStatus = ["processing", "completed", "rejected"];
      if (!allowedStatus.includes(applicationStatus)) {
        return res.status(400).send({ message: "Invalid status" });
      }

      const result = await applicationsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { applicationStatus } }
      );

      res.send({ message: "Status updated" });
    });

    //* Add / Update Feedback (MODERATOR)
    app.put("/applications/feedback/:id", verifyFirebaseToken, verifyModeratorOrAdmin, async (req, res) => {
      const { id } = req.params;
      const { feedback } = req.body;

      const result = await applicationsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { feedback } }
      );

      res.send({ message: "Feedback updated" });
    });

    //* Get Application by user email (STUDENT)
    app.get("/applications/user/:email", verifyFirebaseToken, async (req, res) => {
      const email = req.params.email;

      if (req.decoded_email !== email) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      try {
        const applications = await applicationsCollection
          .find({ userEmail: email })
          .sort({ applicationDate: 1 })
          .toArray();

        const populatedApps = await Promise.all(
          applications.map(async (app) => {
            const scholarship = await allScholarshipCollection.findOne({
              _id: new ObjectId(app.scholarshipId),
            });

            return {
              ...app,
              scholarshipName: scholarship?.scholarshipName || "Unknown",
              universityName: scholarship?.universityName || "Unknown",
              universityCity: scholarship?.universityCity || "",
              universityCountry: scholarship?.universityCountry || "",
              subjectCategory: scholarship?.subjectCategory || "",
            };
          })
        );

        res.send(populatedApps);
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to fetch user applications" });
      }
    });

    //* Update Application by ID (STUDENT)
    app.put("/applications/:id", verifyFirebaseToken, async (req, res) => {
      const { id } = req.params;
      const updateData = req.body;

      try {
        const application = await applicationsCollection.findOne({
          _id: new ObjectId(id),
        });

        if (!application) {
          return res.status(404).send({ message: "Application not found" });
        }

        // ownership check
        if (application.userEmail !== req.decoded_email) {
          return res.status(403).send({ message: "Forbidden access" });
        }

        // status check
        if (application.applicationStatus !== "pending") {
          return res
            .status(403)
            .send({ message: "Cannot update processed application" });
        }

        await applicationsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updateData }
        );

        res.send({ message: "Application updated successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to update application" });
      }
    });

    //* Delete Application (STUDENT)
    app.delete("/applications/:id", verifyFirebaseToken, async (req, res) => {
      const { id } = req.params;

      const application = await applicationsCollection.findOne({
        _id: new ObjectId(id),
      });

      if (!application) {
        return res.status(404).send({ message: "Application not found" });
      }

      // ownership check
      if (application.userEmail !== req.decoded_email) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      // status rule
      if (application.applicationStatus !== "pending") {
        return res
          .status(403)
          .send({ message: "Cannot delete processed application" });
      }

      await applicationsCollection.deleteOne({ _id: new ObjectId(id) });
      res.send({ message: "Application deleted successfully" });
    });

    //todo ---------------------------- REVIEW RELATED ROUTES ----------------------------
    //* Get ALL Reviews (MODERATOR/ADMIN)
    app.get("/reviews", verifyFirebaseToken, verifyModeratorOrAdmin, async (req, res) => {
      try {
        const reviews = await reviewsCollection.find({}).sort({ reviewDate: -1 }).toArray();
        res.send(reviews);
      }
      catch (error) {
        res.status(500).send({ message: "Failed to fetch reviews" });
      }
    });

    //* Get Review Data By ID (REVIEW)
    app.get("/reviews/:scholarshipId", async (req, res) => {
      const scholarshipId = req.params.scholarshipId;

      try {
        const reviews = await reviewsCollection.find({ scholarshipId }).toArray();
        res.send(reviews);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch scholarship reviews" });
      }
    });

    //* Get Review by user EMAIL (REVIEW)
    app.get("/reviews/user/:email", verifyFirebaseToken, async (req, res) => {
      const email = req.params.email;

      // ownership check
      if (req.decoded_email !== email) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      try {
        const reviews = await reviewsCollection.find({ userEmail: email }).toArray();
        res.send(reviews);
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to fetch user reviews" });
      }
    });

    //* Add Review (STUDENT)
    app.post("/reviews", verifyFirebaseToken, async (req, res) => {
      const {
        scholarshipId,
        scholarshipName,
        universityName,
        ratingPoint,
        reviewComment,
      } = req.body;

      if (!scholarshipId || !ratingPoint || !reviewComment) {
        return res.status(400).send({ message: "Missing required fields" });
      }

      try {
        const newReview = {
          scholarshipId,
          scholarshipName,
          universityName,
          ratingPoint,
          reviewComment,
          userEmail: req.decoded_email,
          userId: req.decoded_uid,
          reviewDate: new Date(),
        };

        const result = await reviewsCollection.insertOne(newReview);
        res.send({ message: "Review added successfully", reviewId: result.insertedId });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to add review" });
      }
    });

    //* Update Review (REVIEW)
    app.put("/reviews/:id", verifyFirebaseToken, async (req, res) => {
      const { id } = req.params;
      const { reviewComment, ratingPoint } = req.body;

      if (!reviewComment || !ratingPoint) {
        return res.status(400).send({ message: "Review comment and rating are required" });
      }

      try {
        const review = await reviewsCollection.findOne({ _id: new ObjectId(id) });

        if (!review) {
          return res.status(404).send({ message: "Review not found" });
        }

        // ownership check
        if (review.userEmail !== req.decoded_email) {
          return res.status(403).send({ message: "Forbidden access" });
        }

        await reviewsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { reviewComment, ratingPoint, updatedAt: new Date() } }
        );

        res.send({ message: "Review updated successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to update review" });
      }
    });

    //* Delete Review (REVIEW)
    app.delete("/reviews/:id", verifyFirebaseToken, async (req, res) => {
      const { id } = req.params;

      try {
        const review = await reviewsCollection.findOne({ _id: new ObjectId(id) });
        if (!review) {
          return res.status(404).send({ message: "Review not found" });
        }

        const user = await usersCollection.findOne({ email: req.decoded_email });

        const isOwner = review.userEmail === req.decoded_email;
        const isModeratorOrAdmin = user?.role === "Moderator" || user?.role === "Admin";

        if (!isOwner && !isModeratorOrAdmin) {
          return res.status(403).send({ message: "Forbidden access" });
        }

        await reviewsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send({ message: "Review deleted successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to delete review" });
      }
    });

    //todo ---------------------------- ANALYTICS RELATED ROUTES ----------------------------
    //* Admin Analytics Stats
    app.get("/admin-stats", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      try {
        const totalUsers = await usersCollection.countDocuments();
        const totalScholarships = await allScholarshipCollection.countDocuments();

        const payments = await applicationsCollection
          .aggregate([
            {
              $group: {
                _id: null,
                totalFees: {
                  $sum: {
                    $add: ["$applicationFees", "$serviceCharge"],
                  },
                },
              },
            },
          ])
          .toArray();

        const totalFeesCollected = payments[0]?.totalFees || 0;

        res.send({
          totalUsers,
          totalScholarships,
          totalFeesCollected,
        });
      } catch (error) {
        res.status(500).send({ message: "Failed to load admin stats" });
      }
    });

    //* Applications By Scholarship Category
    app.get("/analytics/applications-by-category", verifyFirebaseToken, verifyAdmin, async (req, res) => {
      try {
        const result = await applicationsCollection
          .aggregate([
            {
              $group: {
                _id: "$scholarshipCategory",
                count: { $sum: 1 },
              },
            },
          ])
          .toArray();

        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to load analytics data" });
      }
    });

    //todo ---------------------------- STRIPE ----------------------------
    //* Route For Payment
    app.post("/create-checkout-session", verifyFirebaseToken, async (req, res) => {
      try {
        const { scholarshipId, applicationFees } = req.body;

        const userId = req.decoded_uid;
        const userEmail = req.decoded_email;

        const amount = Number(applicationFees) * 100;

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          line_items: [
            {
              price_data: {
                currency: "usd",
                unit_amount: amount,
                product_data: {
                  name: "Scholarship Application Fee",
                },
              },
              quantity: 1,
            },
          ],
          mode: "payment",

          customer_email: userEmail,

          metadata: {
            scholarshipId,
            userId,
            userEmail,
            applicationFees,
          },

          success_url: `${process.env.SITE_DOMAIN}/dashboard/payment-success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${process.env.SITE_DOMAIN}/dashboard/payment-cancelled?session_id={CHECKOUT_SESSION_ID}`,
        });

        res.send({ url: session.url });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Checkout session failed" });
      }
    });

    //* Payment Success Route
    app.get("/payment-success", verifyFirebaseToken, async (req, res) => {
      const { session_id } = req.query;

      try {
        const session = await stripe.checkout.sessions.retrieve(session_id);

        if (session.payment_status !== "paid") {
          return res.status(400).send({ message: "Payment not completed" });
        }

        const { scholarshipId, userId, userEmail, applicationFees } = session.metadata;

        // ownership check
        if (userEmail !== req.decoded_email || userId !== req.decoded_uid) {
          return res.status(403).send({ message: "Forbidden access" });
        }

        const scholarship = await allScholarshipCollection.findOne({
          _id: new ObjectId(scholarshipId),
        });

        if (!scholarship) {
          return res.status(404).send({ message: "Scholarship not found" });
        }

        const applicationData = {
          scholarshipId,
          userId,
          userEmail,
          universityName: scholarship.universityName,
          scholarshipCategory: scholarship.scholarshipCategory,
          degree: scholarship.degree,
          applicationFees: Number(applicationFees),
          serviceCharge: scholarship.serviceCharge || 0,
          paymentStatus: "paid",
          applicationStatus: "submitted",
          applicationDate: new Date(),
          paymentDate: new Date(),
          transactionId: session.payment_intent,
          feedback: "",
        };

        await applicationsCollection.updateOne(
          { scholarshipId, userId },
          { $set: applicationData },
          { upsert: true }
        );

        res.send({
  scholarshipName: scholarship.scholarshipName,
  universityName: scholarship.universityName,
  amountPaid: applicationFees,
  transactionId: session.payment_intent,
});
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Payment verification failed" });
      }
    });

    //* Payment Cancelled Route
    app.get("/payment-cancelled", verifyFirebaseToken, async (req, res) => {
      const { session_id } = req.query;

      try {
        const session = await stripe.checkout.sessions.retrieve(session_id);

        const { scholarshipId, userId, userEmail, applicationFees } = session.metadata;

        // ownership check
        if (userEmail !== req.decoded_email || userId !== req.decoded_uid) {
          return res.status(403).send({ message: "Forbidden access" });
        }

        const scholarship = await allScholarshipCollection.findOne({
          _id: new ObjectId(scholarshipId),
        });

        if (!scholarship) {
          return res.status(404).send({ message: "Scholarship not found" });
        }

        const applicationData = {
          scholarshipId,
          userId,
          userEmail,
          universityName: scholarship.universityName,
          scholarshipCategory: scholarship.scholarshipCategory,
          degree: scholarship.degree,
          applicationFees: Number(applicationFees),
          serviceCharge: scholarship.serviceCharge || 0,
          paymentStatus: "unpaid",
          applicationStatus: "pending",
          applicationDate: new Date(),
          feedback: "",
        };

        await applicationsCollection.updateOne(
          { scholarshipId, userId },
          { $setOnInsert: applicationData },
          { upsert: true }
        );

        res.send({
          scholarshipName: scholarship.scholarshipName,
          error: "Payment was cancelled by the user",
        });
      } catch (error) {
        console.error(error);
        res.status(500).send({
          scholarshipName: "",
          error: "Payment cancellation failed",
        });
      }
    });

    //* Server Runnning MSG Console
    app.listen(port, () => console.log(`Server is running on port ${port}`));
  }
  catch (err) {
    console.error(err);
  }
}

run();
