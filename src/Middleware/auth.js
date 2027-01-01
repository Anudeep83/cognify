const jwt = require('jsonwebtoken')

// Runs before a protected route. If the token is valid, the username it holds
// becomes req.user, and the route uses that instead of anything the browser sends.
function requireAuth(req, res, next) {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null

    if (!token) {
        return res.status(401).send('Please log in.')
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
        req.user = payload.user
        next()
    } catch {
        return res.status(401).send('Your session has expired. Please log in again.')
    }
}

module.exports = requireAuth