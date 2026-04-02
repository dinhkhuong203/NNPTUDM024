let express = require('express')
let router = express.Router()
let messageModel = require('../schemas/messages')
let { checkLogin } = require('../utils/authHandler')
let multer = require('multer')
let path = require('path')

// Cấu hình multer lưu file vào uploads/
let storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/')
    },
    filename: function (req, file, cb) {
        let ext = path.extname(file.originalname)
        let filename = Date.now() + '-' + Math.round(Math.random() * 1e9) + ext
        cb(null, filename)
    }
})
let upload = multer({ storage: storage })

// GET /:userID
// Lấy toàn bộ message (from: currentUser, to: userID) và (from: userID, to: currentUser)
router.get('/:userID', checkLogin, async function (req, res, next) {
    try {
        let currentUserID = req.user._id
        let targetUserID = req.params.userID

        let messages = await messageModel.find({
            $or: [
                { from: currentUserID, to: targetUserID },
                { from: targetUserID, to: currentUserID }
            ]
        })
            .populate('from', 'username fullName avatarUrl')
            .populate('to', 'username fullName avatarUrl')
            .sort({ createdAt: 1 })

        res.send(messages)
    } catch (error) {
        res.status(500).send(error.message)
    }
})

// POST /
// Gửi tin nhắn: nếu có file => type: "file", text: path file
//               nếu không có file => type: "text", text: nội dung
router.post('/', checkLogin, upload.single('file'), async function (req, res, next) {
    try {
        let currentUserID = req.user._id
        let { to, text } = req.body

        let messageContent
        if (req.file) {
            messageContent = {
                type: 'file',
                text: req.file.path
            }
        } else {
            messageContent = {
                type: 'text',
                text: text
            }
        }

        let newMessage = new messageModel({
            from: currentUserID,
            to: to,
            messageContent: messageContent
        })

        await newMessage.save()
        await newMessage.populate('from', 'username fullName avatarUrl')
        await newMessage.populate('to', 'username fullName avatarUrl')

        res.send(newMessage)
    } catch (error) {
        res.status(500).send(error.message)
    }
})

// GET /
// Lấy tin nhắn cuối cùng của mỗi cuộc hội thoại mà user hiện tại tham gia
router.get('/', checkLogin, async function (req, res, next) {
    try {
        let currentUserID = req.user._id

        let messages = await messageModel.find({
            $or: [
                { from: currentUserID },
                { to: currentUserID }
            ]
        })
            .populate('from', 'username fullName avatarUrl')
            .populate('to', 'username fullName avatarUrl')
            .sort({ createdAt: -1 })

        // Lấy tin nhắn cuối cùng của mỗi user (mỗi cuộc hội thoại)
        let conversationMap = new Map()
        for (let msg of messages) {
            let otherUserID = msg.from._id.toString() === currentUserID.toString()
                ? msg.to._id.toString()
                : msg.from._id.toString()

            if (!conversationMap.has(otherUserID)) {
                conversationMap.set(otherUserID, msg)
            }
        }

        res.send(Array.from(conversationMap.values()))
    } catch (error) {
        res.status(500).send(error.message)
    }
})

module.exports = router
