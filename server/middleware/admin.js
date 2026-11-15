// Use after requireAuth. Lets only admins through.
function requireAdmin(req, res, next) {
    if (req.userRole !== 'admin') {
        return res.status(403).json({ error: 'Admin access only' });
    }
    next();
}

module.exports = requireAdmin;