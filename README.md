# Sales register (React + Express + MongoDB)
Needs Node.js 18+ and MongoDB running locally (or set MONGO_URI to an Atlas string).

Terminal 1:
    cd server && npm install && npm run seed && npm start
Terminal 2:
    cd client && npm install && npm run dev
Open http://localhost:5173

Note: running seed again deletes and recreates the records. All data is made up.

## Upload your own data
Use the upload button with a CSV file that has the same column names as sample.csv. Dates must be YYYY-MM-DD. Uploading replaces all existing records.

## Deploy (Render + MongoDB Atlas)
Build command: npm run build    Start command: npm start
Environment variables: MONGO_URI (Atlas string, with database name /salesdb), DISABLE_UPLOAD=true (optional)
