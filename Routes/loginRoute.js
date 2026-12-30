const LoginSchema = require('../SchemaModel/loginModel')
const express = require('express')
const router = express.Router()
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

// The token holds the username and an expiry time, signed with JWT_SECRET from .env
function makeToken(userName) {
    return jwt.sign({ user: userName }, process.env.JWT_SECRET, { expiresIn: '1h' })
}

const USERNAME_RULE = /^[A-Za-z0-9_.-]{3,30}$/

// POST /auth/register  ->  create an account, then log in
router.post('/register', async (req, res) => {
    try {
        const userName = String(req.body.userName || '').trim()
        const password = String(req.body.password || '')

        if (!USERNAME_RULE.test(userName)) {
            return res.status(400).json({
                message: 'Username must be 3 to 30 characters: letters, numbers, dot, dash or underscore.'
            })
        }
        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({ message: 'Password must be 8 to 72 characters.' })
        }

        const taken = await LoginSchema.findOne({ userName })
        if (taken) {
            return res.status(409).json({ message: 'That username is already taken.' })
        }

        const hashedPassword = await bcrypt.hash(password, 10)
        const newUser = await LoginSchema.create({ userName, password: hashedPassword })

        return res.status(201).json({
            message: 'Account created',
            userName: newUser.userName,
            token: makeToken(newUser.userName)
        })
    }
    catch (e) {
        if (e.code === 11000) {
            return res.status(409).json({ message: 'That username is already taken.' })
        }
        console.log('error in register:', e.message)
        res.status(500).json({ message: 'Something went wrong. Please try again.' })
    }
})

// POST /auth/login  ->  check the password and return a token
router.post('/login', async (req, res) => {
    try {
        const userName = String(req.body.userName || '').trim()
        const password = String(req.body.password || '')

        if (!userName || !password) {
            return res.status(400).json({ message: 'Username and password are required.' })
        }

        const user = await LoginSchema.findOne({ userName })
        const isMatch = user ? await bcrypt.compare(password, user.password) : false

        // same message for "no such user" and "wrong password", so it does not reveal which usernames exist
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid username or password.' })
        }

        return res.status(200).json({
            message: 'Login successful',
            userName: user.userName,
            token: makeToken(user.userName)
        })
    }
    catch (e) {
        console.log('error in login:', e.message)
        res.status(500).json({ message: 'Something went wrong. Please try again.' })
    }
})

module.exports = router