# User Management Scripts

## Create User Script

Creates a new user directly in the database. This is the recommended way to add users since registration is disabled in the UI.

### Usage

**Node.js script:**
```bash
cd backend
node scripts/create-user.js <username> <password> [email]
```

**Shell wrapper (easier):**
```bash
cd backend
./scripts/create-user.sh <username> <password> [email]
```

### Examples

```bash
# Create user with username and password (email will be auto-generated as username@localhost)
./scripts/create-user.sh admin mypassword123

# Create user with username, password, and email
./scripts/create-user.sh admin mypassword123 admin@example.com
```

### Requirements

- Node.js installed
- `.env` file in the backend directory with `DATABASE_URL` configured
- Database must be initialized (tables created)

### Notes

- Password must be at least 6 characters long
- Username must be unique
- Email must be unique (if provided)
- If email is not provided, it will be set to `username@localhost`
- Password is automatically hashed using bcrypt

### Troubleshooting

**Error: DATABASE_URL not set**
- Make sure you have a `.env` file in the backend directory
- Ensure `DATABASE_URL` is set in the `.env` file

**Error: Username already exists**
- The username is already taken, choose a different one

**Error: Email already exists**
- The email is already in use, choose a different one

**Error: Password must be at least 6 characters**
- Use a longer password

