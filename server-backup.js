const express = require("express");
const mysql = require("mysql2");
const path = require("path");
const app = express();
const PORT = 3000;
// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
// MySQL connection
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "Oliva",
    database: "blood_donor_db"
});
// Connect to MySQL
db.connect((err) => {
    if (err) {
        console.error("MySQL connection failed:", err.message);
        return;
    }
    console.log("MySQL connected successfully!");
});
// Home page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});
// Register donor
app.post("/api/donors", (req, res) => {
    const {
        full_name,
        age,
        gender,
        blood_group,
        city,
        phone
    } = req.body;
    if (
        !full_name || !age || !gender ||
        !blood_group || !city || !phone
    ) {
        return res.status(400).json({
            success: false,
            message: "Please fill all required fields."
        });
    }
    const donorAge = Number(age);
    const donorPhone = String(phone).trim();
    const name = String(full_name).trim();
    const donorCity = String(city).trim();
    const validGroups = [
        "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"
    ];
    if (!Number.isInteger(donorAge) ||
        donorAge < 18 || donorAge > 65) {
        return res.status(400).json({
            success: false,
            message: "Age must be between 18 and 65."
        });
    }
    if (!/^[0-9]{10}$/.test(donorPhone)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid 10-digit phone number."
        });
    }
    if (!validGroups.includes(blood_group)) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid blood group."
        });
    }
    
const sql =
    "INSERT INTO donors " +
    "(full_name, age, gender, blood_group, city, phone) " +
    "VALUES (?, ?, ?, ?, ?, ?)";

const values = [
    name,
    donorAge,
    gender,
    blood_group,
    donorCity,
    donorPhone
];

console.log("DONOR SQL:", JSON.stringify(sql));

db.query(sql, values, (err, result) => {
    if (err) {
        console.error("Donor registration error:", err.message);
        return res.status(500).json({
            success: false,
            message: "Database error: " + err.message
        });
    }

    return res.status(201).json({
        success: true,
        message: "Donor registered successfully!",
        donorId: result.insertId
    });
});

// Get all donors or search donors
app.get("/api/donors", (req, res) => {
    const { blood_group, city, search } = req.query;
    let sql = "SELECT * FROM donors WHERE 1=1";
    const values = [];
    if (blood_group) {
        sql += " AND blood_group = ?";
        values.push(blood_group);
    }
    if (city) {
        sql += " AND city LIKE ?";
        values.push(`%${city}%`);
    }
    if (search) {
        sql += " AND (full_name LIKE ? OR phone LIKE ?)";
        values.push(`%${search}%`, `%${search}%`);
    }
    sql += " ORDER BY id DESC";
    db.query(sql, values, (err, results) => {
        if (err) {
            console.error("Fetch donors error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to fetch donors."
            });
        }
        res.json({
            success: true,
            count: results.length,
            donors: results
        });
    });
});
// Get one donor
app.get("/api/donors/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            success: false,
            message: "Invalid donor ID."
        });
    }
    db.query(
        "SELECT * FROM donors WHERE id = ?",
        [id],
        (err, results) => {
            if (err) {
                console.error("Fetch donor error:", err.message);
                return res.status(500).json({
                    success: false,
                    message: "Unable to fetch donor."
                });
            }
            if (results.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Donor not found."
                });
            }
            res.json({
                success: true,
                donor: results[0]
            });
        }
    );
});
// Update donor
app.put("/api/donors/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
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
        !full_name || !age || !gender ||
        !blood_group || !city || !phone
    ) {
        return res.status(400).json({
            success: false,
            message: "Please fill all required fields."
        });
    }
    const donorAge = Number(age);
    const donorPhone = String(phone).trim();
    const validGroups = [
        "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"
    ];
    if (!Number.isInteger(donorAge) ||
        donorAge < 18 || donorAge > 65) {
        return res.status(400).json({
            success: false,
            message: "Age must be between 18 and 65."
        });
    }
    if (!/^[0-9]{10}$/.test(donorPhone)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid 10-digit phone number."
        });
    }
    if (!validGroups.includes(blood_group)) {
        return res.status(400).json({
            success: false,
            message: "Invalid blood group."
        });
    }
    const sql = `
        UPDATE donors
        SET full_name = ?, age = ?, gender = ?,
            blood_group = ?, city = ?, phone = ?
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
    db.query(sql, values, (err, result) => {
        if (err) {
            console.error("Update donor error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to update donor."
            });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Donor not found, or no changes were made."
            });
        }
        res.json({
            success: true,
            message: "Donor updated successfully!"
        });
    });
});
// Delete donor
app.delete("/api/donors/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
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
                console.error("Delete donor error:", err.message);
                return res.status(500).json({
                    success: false,
                    message: "Unable to delete donor."
                });
            }
            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Donor not found."
                });
            }
            res.json({
                success: true,
                message: "Donor deleted successfully!"
            });
        }
    );
});
// Dashboard statistics
app.get("/api/dashboard", (req, res) => {
    const sql = `
        SELECT
            COUNT(*) AS totalDonors,
            COUNT(DISTINCT blood_group) AS bloodGroups
        FROM donors
    `;
    db.query(sql, (err, results) => {
        if (err) {
            console.error("Dashboard error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to load dashboard."
            });
        }
        res.json({
            success: true,
            statistics: results[0]
        });
    });
});
// Dashboard statistics API
app.get("/api/dashboard", (req, res) => {
    const sql = `
        SELECT
            COUNT(*) AS totalDonors,
            COUNT(DISTINCT NULLIF(TRIM(city), '')) AS totalCities
        FROM donors
    `;
    db.query(sql, (err, results) => {
        if (err) {
            console.error("Dashboard statistics error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to load dashboard statistics."
            });
        }
        const totals = results[0];
        const groupSql = `
            SELECT blood_group, COUNT(*) AS total
            FROM donors
            GROUP BY blood_group
            ORDER BY blood_group
        `;
        db.query(groupSql, (groupErr, groupResults) => {
            if (groupErr) {
                console.error("Blood group statistics error:", groupErr.message);
                return res.status(500).json({
                    success: false,
                    message: "Unable to load blood group statistics."
                });
            }
            res.json({
                success: true,
                totalDonors: totals.totalDonors,
                totalCities: totals.totalCities,
                totalBloodGroups: groupResults.length,
                bloodGroups: groupResults
            });
        });
    });
});
// Create a blood request
app.post("/api/blood-requests", (req, res) => {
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
        "A+", "A-", "B+", "B-",
        "O+", "O-", "AB+", "AB-"
    ];
    if (
        !patient_name?.trim() ||
        !blood_group ||
        !units ||
        !hospital_name?.trim() ||
        !city?.trim() ||
        !contact_phone
    ) {
        return res.status(400).json({
            success: false,
            message: "Please fill all required fields."
        });
    }
    if (!validGroups.includes(blood_group)) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid blood group."
        });
    }
    const unitCount = Number(units);
    if (!Number.isInteger(unitCount) || unitCount < 1 || unitCount > 20) {
        return res.status(400).json({
            success: false,
            message: "Units must be between 1 and 20."
        });
    }
    if (!/^[0-9]{10}$/.test(contact_phone)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid 10-digit contact number."
        });
    }
    const validUrgencies = ["Normal", "Urgent", "Emergency"];
    const requestUrgency = urgency || "Normal";
    if (!validUrgencies.includes(requestUrgency)) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid urgency."
        });
    }
    const sql = `
        INSERT INTO blood_requests
        (patient_name, blood_group, units, hospital_name,
         city, contact_phone, urgency)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const values = [
        patient_name.trim(),
        blood_group,
        unitCount,
        hospital_name.trim(),
        city.trim(),
        contact_phone,
        requestUrgency
    ];
    db.query(sql, values, (err, result) => {
        if (err) {
            console.error("Blood request error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to save blood request."
            });
        }
        res.status(201).json({
            success: true,
            message: "Blood request submitted successfully.",
            requestId: result.insertId
        });
    });
});
// View blood requests
app.get("/api/blood-requests", (req, res) => {
    const sql = `
        SELECT id, patient_name, blood_group, units,
               hospital_name, city, urgency, status, created_at
        FROM blood_requests
        ORDER BY created_at DESC
    `;
    db.query(sql, (err, results) => {
        if (err) {
            console.error("Load blood requests error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Unable to load blood requests."
            });
        }
        res.json({
            success: true,
            requests: results
        });
    });
});
// Start server
app.listen(PORT, () => {
    console.log(
        `Harshini BloodCare running at http://localhost:${PORT}`
    );
});