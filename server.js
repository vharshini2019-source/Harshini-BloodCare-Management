require("dotenv").config();
const express = require("express");
const mysql = require("mysql2");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");

const app = express();

const PORT = process.env.PORT || 3000;
const isProduction =
    process.env.NODE_ENV === "production";

if (isProduction) {
    app.set("trust proxy", 1);
}

app.use(express.json());
app.use(
    express.urlencoded({ extended: true })
);

// =====================================
// ADMIN ENVIRONMENT CONFIGURATION
// =====================================

if (
    !process.env.ADMIN_USERNAME ||
    !process.env.ADMIN_PASSWORD_HASH ||
    !process.env.SESSION_SECRET
) {
    throw new Error(
        "Admin environment variables are missing. Check your .env file."
    );
}

// =====================================
// SESSION CONFIGURATION
// =====================================

app.use(
    session({
        name: "bloodcare.sid",
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: isProduction,
            maxAge: 60 * 60 * 1000
        }
    })
);

// =====================================
// ADMIN AUTHENTICATION MIDDLEWARE
// =====================================

function requireAdmin(req, res, next) {

    if (
        req.session &&
        req.session.isAdmin === true
    ) {
        return next();
    }

    return res.status(401).json({
        success: false,
        authenticated: false,
        message: "Please log in as admin."
    });
}

// =====================================
// STATIC FRONTEND FILES
// =====================================

app.use(
    express.static(
        path.join(__dirname, "public")
    )
);

// =====================================
// MYSQL DATABASE CONNECTION
// =====================================

const db = mysql.createPool({

    host:
        process.env.DB_HOST ||
        "localhost",

    port:
        Number(
            process.env.DB_PORT || 3306
        ),

    user:
        process.env.DB_USER ||
        "root",

    password:
        process.env.DB_PASSWORD,

    database:
        process.env.DB_NAME ||
        "blood_donor_db",

    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0
});

db.getConnection((err, connection) => {

    if (err) {
        console.error(
            "MySQL connection failed:",
            err.message
        );

        return;
    }

    console.log(
        "MySQL connected successfully!"
    );

    connection.release();
});

// =====================================
// HOMEPAGE
// =====================================

app.get("/", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "public",
            "index.html"
        )
    );
});

// =====================================
// VIEW BLOOD REQUESTS PAGE
// =====================================

app.get(
    "/blood-requests.html",
    (req, res) => {

        res.sendFile(
            path.join(
                __dirname,
                "public",
                "blood-requests.html"
            )
        );
    }
);

// =====================================
// REGISTER DONOR
// =====================================

app.post(
    "/api/donors",
    (req, res) => {

        const {
            full_name,
            age,
            gender,
            blood_group,
            city,
            phone
        } = req.body;

        if (
            !full_name ||
            !age ||
            !gender ||
            !blood_group ||
            !city ||
            !phone
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Please fill all required fields."
            });
        }

        const name =
            String(full_name).trim();

        const donorAge = Number(age);

        const donorCity =
            String(city).trim();

        const donorPhone =
            String(phone).trim();

        const validGroups = [
            "A+", "A-",
            "B+", "B-",
            "AB+", "AB-",
            "O+", "O-"
        ];

        if (!name || !donorCity) {
            return res.status(400).json({
                success: false,
                message:
                    "Name and city cannot be empty."
            });
        }

        if (
            !Number.isInteger(donorAge) ||
            donorAge < 18 ||
            donorAge > 65
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Age must be between 18 and 65."
            });
        }

        if (
            !/^[0-9]{10}$/.test(donorPhone)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Enter a valid 10-digit phone number."
            });
        }

        if (
            !validGroups.includes(blood_group)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Please select a valid blood group."
            });
        }

        const sql = `
            INSERT INTO donors
            (
                full_name,
                age,
                gender,
                blood_group,
                city,
                phone
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `;

        const values = [
            name,
            donorAge,
            gender,
            blood_group,
            donorCity,
            donorPhone
        ];

        db.query(
            sql,
            values,
            (err, result) => {

                if (err) {

                    console.error(
                        "Donor registration error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to register donor."
                    });
                }

                return res.status(201).json({
                    success: true,
                    message:
                        "Donor registered successfully!",
                    donorId: result.insertId
                });
            }
        );
    }
);

// =====================================
// GET / SEARCH DONORS — ADMIN ONLY
// =====================================

app.get(
    "/api/donors",
    requireAdmin,
    (req, res) => {

        const {
            blood_group,
            city,
            search
        } = req.query;

        let sql = `
            SELECT
                id,
                full_name,
                age,
                gender,
                blood_group,
                city,
                phone,
                created_at
            FROM donors
            WHERE 1 = 1
        `;

        const values = [];

        if (blood_group) {
            sql +=
                " AND blood_group = ?";

            values.push(blood_group);
        }

        if (city) {
            sql +=
                " AND city LIKE ?";

            values.push(`%${city}%`);
        }

        if (search) {
            sql += `
                AND (
                    full_name LIKE ?
                    OR phone LIKE ?
                )
            `;

            values.push(
                `%${search}%`,
                `%${search}%`
            );
        }

        sql += " ORDER BY id ASC";

        db.query(
            sql,
            values,
            (err, results) => {

                if (err) {

                    console.error(
                        "Fetch donors error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to fetch donors."
                    });
                }

                return res.json({
                    success: true,
                    count: results.length,
                    donors: results
                });
            }
        );
    }
);

// =====================================
// GET ONE DONOR — ADMIN ONLY
// =====================================

app.get(
    "/api/donors/:id",
    requireAdmin,
    (req, res) => {

        const id =
            Number(req.params.id);

        if (
            !Number.isInteger(id) ||
            id < 1
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid donor ID."
            });
        }

        const sql = `
            SELECT
                id,
                full_name,
                age,
                gender,
                blood_group,
                city,
                phone,
                created_at
            FROM donors
            WHERE id = ?
        `;

        db.query(
            sql,
            [id],
            (err, results) => {

                if (err) {

                    console.error(
                        "Fetch donor error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to fetch donor."
                    });
                }

                if (results.length === 0) {
                    return res.status(404).json({
                        success: false,
                        message: "Donor not found."
                    });
                }

                return res.json({
                    success: true,
                    donor: results[0]
                });
            }
        );
    }
);

// =====================================
// UPDATE DONOR — ADMIN ONLY
// =====================================

app.put(
    "/api/donors/:id",
    requireAdmin,
    (req, res) => {

        const id =
            Number(req.params.id);

        if (
            !Number.isInteger(id) ||
            id < 1
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid donor ID."
            });
        }

        const {
            full_name,
            age,
            gender,
            blood_group,
            city,
            phone
        } = req.body;

        if (
            !full_name ||
            !age ||
            !gender ||
            !blood_group ||
            !city ||
            !phone
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Please fill all required fields."
            });
        }

        const donorAge = Number(age);

        const donorPhone =
            String(phone).trim();

        const validGroups = [
            "A+", "A-",
            "B+", "B-",
            "AB+", "AB-",
            "O+", "O-"
        ];

        if (
            !Number.isInteger(donorAge) ||
            donorAge < 18 ||
            donorAge > 65
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Age must be between 18 and 65."
            });
        }

        if (
            !/^[0-9]{10}$/.test(donorPhone)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Enter a valid 10-digit phone number."
            });
        }

        if (
            !validGroups.includes(blood_group)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid blood group."
            });
        }

        const sql = `
            UPDATE donors
            SET
                full_name = ?,
                age = ?,
                gender = ?,
                blood_group = ?,
                city = ?,
                phone = ?
            WHERE id = ?
        `;

        const values = [
            String(full_name).trim(),
            donorAge,
            gender,
            blood_group,
            String(city).trim(),
            donorPhone,
            id
        ];

        db.query(
            sql,
            values,
            (err, result) => {

                if (err) {

                    console.error(
                        "Update donor error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to update donor."
                    });
                }

                if (
                    result.affectedRows === 0
                ) {
                    return res.status(404).json({
                        success: false,
                        message:
                            "Donor not found or no changes were made."
                    });
                }

                return res.json({
                    success: true,
                    message:
                        "Donor updated successfully!"
                });
            }
        );
    }
);

// =====================================
// DELETE DONOR — ADMIN ONLY
// =====================================

app.delete(
    "/api/donors/:id",
    requireAdmin,
    (req, res) => {

        const id =
            Number(req.params.id);

        if (
            !Number.isInteger(id) ||
            id < 1
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid donor ID."
            });
        }

        db.query(
            "DELETE FROM donors WHERE id = ?",
            [id],
            (err, result) => {

                if (err) {

                    console.error(
                        "Delete donor error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to delete donor."
                    });
                }

                if (
                    result.affectedRows === 0
                ) {
                    return res.status(404).json({
                        success: false,
                        message:
                            "Donor not found."
                    });
                }

                return res.json({
                    success: true,
                    message:
                        "Donor deleted successfully!"
                });
            }
        );
    }
);

// =====================================
// DASHBOARD STATISTICS
// =====================================

app.get(
    "/api/dashboard",
    (req, res) => {

        const totalsSql = `
            SELECT
                COUNT(*) AS totalDonors,

                COUNT(
                    DISTINCT NULLIF(
                        TRIM(city),
                        ''
                    )
                ) AS totalCities

            FROM donors
        `;

        db.query(
            totalsSql,
            (err, totalsRows) => {

                if (err) {

                    console.error(
                        "Dashboard statistics error:",
                        err.message
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to load dashboard statistics."
                    });
                }

                const groupSql = `
                    SELECT
                        blood_group,
                        COUNT(*) AS total
                    FROM donors
                    GROUP BY blood_group
                    ORDER BY blood_group
                `;

                db.query(
                    groupSql,
                    (groupErr, groupRows) => {

                        if (groupErr) {

                            console.error(
                                "Blood group statistics error:",
                                groupErr.message
                            );

                            return res.status(500).json({
                                success: false,
                                message:
                                    "Unable to load blood group statistics."
                            });
                        }

                        return res.json({

                            success: true,

                            totalDonors:
                                totalsRows[0].totalDonors,

                            totalCities:
                                totalsRows[0].totalCities,

                            totalBloodGroups:
                                groupRows.length,

                            bloodGroups:
                                groupRows,

                            statistics: {

                                totalDonors:
                                    totalsRows[0].totalDonors,

                                bloodGroups:
                                    groupRows.length
                            }
                        });
                    }
                );
            }
        );
    }
);

// =====================================
// SUBMIT BLOOD REQUEST
// =====================================

app.post(
    "/api/blood-requests",
    (req, res) => {

        const {

            patient_name,
            blood_group,
            units,
            hospital_name,
            city,
            contact_phone,
            urgency

        } = req.body;

        const validGroups = [

            "A+", "A-",
            "B+", "B-",
            "O+", "O-",
            "AB+", "AB-"
        ];

        if (

            !String(
                patient_name || ""
            ).trim() ||

            !blood_group ||
            !units ||

            !String(
                hospital_name || ""
            ).trim() ||

            !String(
                city || ""
            ).trim() ||

            !contact_phone

        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Please fill all required fields."
            });
        }

        if (
            !validGroups.includes(blood_group)
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Please select a valid blood group."
            });
        }

        const unitCount =
            Number(units);

        if (

            !Number.isInteger(unitCount) ||
            unitCount < 1 ||
            unitCount > 20

        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Units must be between 1 and 20."
            });
        }

        const contactPhone =
            String(contact_phone).trim();

        if (
            !/^[0-9]{10}$/.test(contactPhone)
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Enter a valid 10-digit contact number."
            });
        }

        const validUrgencies = [

            "Normal",
            "Urgent",
            "Emergency"
        ];

        const requestUrgency =
            urgency || "Normal";

        if (

            !validUrgencies.includes(
                requestUrgency
            )

        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Please select a valid urgency."
            });
        }

        const sql = `

            INSERT INTO blood_requests

            (
                patient_name,
                blood_group,
                units,
                hospital_name,
                city,
                contact_phone,
                urgency
            )

            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        const values = [

            String(patient_name).trim(),

            blood_group,

            unitCount,

            String(hospital_name).trim(),

            String(city).trim(),

            contactPhone,

            requestUrgency
        ];

        db.query(

            sql,

            values,

            (err, result) => {

                if (err) {

                    console.error(

                        "Blood request error:",

                        err.message
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to save blood request."
                    });
                }

                return res.status(201).json({

                    success: true,

                    message:
                        "Blood request submitted successfully.",

                    requestId:
                        result.insertId
                });
            }
        );
    }
);

// =====================================
// GET PUBLIC BLOOD REQUESTS
// =====================================

app.get(

    "/api/blood-requests",

    (req, res) => {

        const sql = `

            SELECT

                id,

                patient_name,

                blood_group,

                units,

                hospital_name,

                city,

                urgency,

                status,

                created_at

            FROM blood_requests

            ORDER BY created_at DESC
        `;

        db.query(

            sql,

            (err, results) => {

                if (err) {

                    console.error(

                        "Load blood requests error:",

                        err.message
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to load blood requests."
                    });
                }

                return res.status(200).json({

                    success: true,

                    requests: results
                });
            }
        );
    }
);

// =====================================
// ADMIN LOGIN
// =====================================

app.post(

    "/api/admin/login",

    (req, res) => {

        const username =

            String(
                req.body.username || ""
            );

        const password =

            String(
                req.body.password || ""
            );

        if (

            username !==
            process.env.ADMIN_USERNAME

        ) {

            return res.status(401).json({

                success: false,

                message:
                    "Invalid username or password."
            });
        }

        bcrypt.compare(

            password,

            process.env.ADMIN_PASSWORD_HASH,

            (err, match) => {

                if (err) {

                    console.error(

                        "Admin password verification failed."
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Login could not be completed."
                    });
                }

                if (!match) {

                    return res.status(401).json({

                        success: false,

                        message:
                            "Invalid username or password."
                    });
                }

                req.session.regenerate(

                    (sessionErr) => {

                        if (sessionErr) {

                            console.error(

                                "Session creation failed."
                            );

                            return res.status(500).json({

                                success: false,

                                message:
                                    "Login could not be completed."
                            });
                        }

                        req.session.isAdmin = true;

                        req.session.save(

                            (saveErr) => {

                                if (saveErr) {

                                    console.error(

                                        "Session save failed."
                                    );

                                    return res.status(500).json({

                                        success: false,

                                        message:
                                            "Login could not be completed."
                                    });
                                }

                                return res.json({

                                    success: true,

                                    message:
                                        "Login successful."
                                });
                            }
                        );
                    }
                );
            }
        );
    }
);

// =====================================
// CHECK ADMIN SESSION
// =====================================

app.get(

    "/api/admin/session",

    (req, res) => {

        return res.json({

            authenticated:

                req.session?.isAdmin === true
        });
    }
);

// =====================================
// ADMIN LOGOUT
// =====================================

app.post(

    "/api/admin/logout",

    (req, res) => {

        if (!req.session) {

            return res.json({

                success: true
            });
        }

        req.session.destroy(

            (err) => {

                if (err) {

                    return res.status(500).json({

                        success: false,

                        message:
                            "Logout failed."
                    });
                }

                res.clearCookie(

                    "bloodcare.sid",

                    {

                        path: "/",

                        httpOnly: true,

                        sameSite: "lax",

                        secure: isProduction
                    }
                );

                return res.json({

                    success: true,

                    message: "Logged out."
                });
            }
        );
    }
);

// =====================================
// ADMIN-ONLY BLOOD REQUEST LIST
// =====================================

app.get(

    "/api/admin/blood-requests",

    requireAdmin,

    (req, res) => {

        const sql = `

            SELECT

                id,

                patient_name,

                blood_group,

                units,

                hospital_name,

                city,

                contact_phone,

                urgency,

                status,

                created_at

            FROM blood_requests

            ORDER BY created_at ASC
        `;

        db.query(

            sql,

            (err, rows) => {

                if (err) {

                    console.error(

                        "Admin request list failed:",

                        err.message
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to load requests."
                    });
                }

                return res.json({

                    success: true,

                    requests: rows
                });
            }
        );
    }
);

// =====================================
// ADMIN-ONLY DONOR LIST
// =====================================

app.get(

    "/api/admin/donors",

    requireAdmin,

    (req, res) => {

        const sql = `

            SELECT *

            FROM donors

            ORDER BY id ASC
        `;

        db.query(

            sql,

            (err, results) => {

                if (err) {

                    console.error(

                        "Admin donor list failed:",

                        err.message
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to fetch donors."
                    });
                }

                return res.json({

                    success: true,

                    count: results.length,

                    donors: results
                });
            }
        );
    }
);

// =====================================
// START SERVER
// =====================================

app.listen(

    PORT,

    "0.0.0.0",

    () => {

        console.log(

            `Harshini BloodCare running on port ${PORT}`
        );
    }
);