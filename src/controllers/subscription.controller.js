import mongoose, {isValidObjectId} from "mongoose"
import {User} from "../models/user.model.js"
import { Subscription } from "../models/subscription.model.js"
import {ApiError} from "../utils/ApiError.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"


const toggleSubscription = asyncHandler(async (req, res) => {
    const {channelId} = req.params
    if (!isValidObjectId(channelId)) {
        throw new ApiError(400, "Invalid channelId")
    }

    const channelExists = await User.exists({ _id: channelId })
    if (!channelExists) throw new ApiError(404, "Channel not found")
    if (channelId === String(req.user._id)) {
        throw new ApiError(400, "You cannot subscribe to your own channel")
    }

    const subscription = await Subscription.findOne({
        subscriber: req.user._id,
        channel: channelId,
    })

    if (subscription) {
        await subscription.deleteOne()
        return res.status(200).json(new ApiResponse(200, { subscribed: false }, "Unsubscribed successfully"))
    }

    await Subscription.create({ subscriber: req.user._id, channel: channelId })
    return res.status(200).json(new ApiResponse(200, { subscribed: true }, "Subscribed successfully"))
})

// controller to return subscriber list of a channel
const getUserChannelSubscribers = asyncHandler(async (req, res) => {
    const {subscriberId} = req.params
    if (!isValidObjectId(subscriberId)) throw new ApiError(400, "Invalid subscriberId")
    if (!(await User.exists({ _id: subscriberId }))) throw new ApiError(404, "User not found")

    const subscribers = await Subscription.aggregate([
        { $match: { channel: new mongoose.Types.ObjectId(subscriberId) } },
        {
            $lookup: {
                from: "users",
                localField: "subscriber",
                foreignField: "_id",
                as: "subscriber",
                pipeline: [{ $project: { username: 1, fullName: 1, avatar: 1 } }],
            },
        },
        { $unwind: "$subscriber" },
        { $replaceRoot: { newRoot: "$subscriber" } },
    ])

    return res.status(200).json(new ApiResponse(200, subscribers, "Channel subscribers fetched successfully"))
})

// controller to return channel list to which user has subscribed
const getSubscribedChannels = asyncHandler(async (req, res) => {
    const { channelId } = req.params
    if (!isValidObjectId(channelId)) throw new ApiError(400, "Invalid channelId")
    if (!(await User.exists({ _id: channelId }))) throw new ApiError(404, "User not found")

    const channels = await Subscription.aggregate([
        { $match: { subscriber: new mongoose.Types.ObjectId(channelId) } },
        {
            $lookup: {
                from: "users",
                localField: "channel",
                foreignField: "_id",
                as: "channel",
                pipeline: [{ $project: { username: 1, fullName: 1, avatar: 1 } }],
            },
        },
        { $unwind: "$channel" },
        { $replaceRoot: { newRoot: "$channel" } },
    ])

    return res.status(200).json(new ApiResponse(200, channels, "Subscribed channels fetched successfully"))
})

export {
    toggleSubscription,
    getUserChannelSubscribers,
    getSubscribedChannels
}
