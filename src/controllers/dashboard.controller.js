import mongoose from "mongoose"
import {Video} from "../models/video.model.js"
import {Subscription} from "../models/subscription.model.js"
import {Like} from "../models/like.model.js"
import {ApiError} from "../utils/ApiError.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const getChannelStats = asyncHandler(async (req, res) => {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user._id)

    const [videoStats, subscriberCount, videoIds] = await Promise.all([
        Video.aggregate([
            { $match: { owner: ownerId } },
            { $group: { _id: null, totalVideos: { $sum: 1 }, totalViews: { $sum: "$views" } } },
        ]),
        Subscription.countDocuments({ channel: ownerId }),
        Video.find({ owner: ownerId }).distinct("_id"),
    ])

    const totalLikes = videoIds.length
        ? await Like.countDocuments({ video: { $in: videoIds } })
        : 0

    const stats = videoStats[0] || { totalVideos: 0, totalViews: 0 }

    return res.status(200).json(new ApiResponse(200, {
        totalVideos: stats.totalVideos,
        totalViews: stats.totalViews,
        totalSubscribers: subscriberCount,
        totalLikes,
    }, "Channel stats fetched successfully"))
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(500, "Failed to fetch channel stats", [error.message])
  }
})

const getChannelVideos = asyncHandler(async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10))

    const videos = await Video.aggregatePaginate(
        Video.aggregate([
            { $match: { owner: new mongoose.Types.ObjectId(req.user._id) } },
            { $sort: { createdAt: -1 } },
        ]),
        { page, limit }
    )
    
    return res.status(200).json(new ApiResponse(200, videos, "Channel videos fetched successfully"))
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(500, "Failed to fetch channel videos", [error.message])
  }
})

export {
    getChannelStats, 
    getChannelVideos
    }
