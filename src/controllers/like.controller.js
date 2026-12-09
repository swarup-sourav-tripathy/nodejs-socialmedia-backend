import mongoose, {isValidObjectId} from "mongoose"
import {Like} from "../models/like.model.js"
import {Video} from "../models/video.model.js"
import {Comment} from "../models/comment.model.js"
import {Tweet} from "../models/tweet.model.js"
import {ApiError} from "../utils/ApiError.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const toggleVideoLike = asyncHandler(async (req, res) => {
    const {videoId} = req.params
    return toggleLike({ video: videoId }, req, res, Video, "Video")
})

const toggleCommentLike = asyncHandler(async (req, res) => {
    const {commentId} = req.params
    return toggleLike({ comment: commentId }, req, res, Comment, "Comment")

})

const toggleTweetLike = asyncHandler(async (req, res) => {
    const {tweetId} = req.params
    return toggleLike({ tweet: tweetId }, req, res, Tweet, "Tweet")
})

const getLikedVideos = asyncHandler(async (req, res) => {
    const likes = await Like.aggregate([
        { $match: { likedBy: new mongoose.Types.ObjectId(req.user._id), video: { $exists: true } } },
        { $lookup: { from: "videos", localField: "video", foreignField: "_id", as: "video" } },
        { $unwind: "$video" },
        { $match: { "video.isPublished": true } },
        { $sort: { createdAt: -1 } },
        { $replaceRoot: { newRoot: "$video" } },
    ])
    return res.status(200).json(new ApiResponse(200, likes, "Liked videos fetched successfully"))
})

const toggleLike = async (target, req, res, Model, label) => {
    const [field, id] = Object.entries(target)[0]

    if (!isValidObjectId(id)) throw new ApiError(400, `Invalid ${field}Id`)
    if (!(await Model.exists({ _id: id }))) throw new ApiError(404, `${label} not found`)

    const filter = { ...target, likedBy: req.user._id }
    const existingLike = await Like.findOne(filter)

    if (existingLike) {
        await existingLike.deleteOne()
        return res.status(200).json(new ApiResponse(200, { liked: false }, `${label} unliked successfully`))
    }
    
    await Like.create(filter)
    return res.status(200).json(new ApiResponse(200, { liked: true }, `${label} liked successfully`))
}

export {
    toggleCommentLike,
    toggleTweetLike,
    toggleVideoLike,
    getLikedVideos
}
