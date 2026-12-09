import mongoose, { isValidObjectId } from "mongoose";
import { Video } from "../models/video.model.js";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";

const getAllVideos = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    query,
    sortBy = "createdAt",
    sortType = "desc",
    userId,
  } = req.query;
  const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNumber = Math.min(
    100,
    Math.max(1, Number.parseInt(limit, 10) || 10)
  );
  const sortField = [
    "createdAt",
    "updatedAt",
    "views",
    "duration",
    "tittle",
  ].includes(sortBy)
    ? sortBy
    : "createdAt";
  const sortOrder = String(sortType).toLowerCase() === "asc" ? 1 : -1;
  const match = { isPublished: true };

  if (userId) {
    if (!isValidObjectId(userId)) {
      throw new ApiError(400, "Invalid userId");
    }
    if (!(await User.exists({ _id: userId }))) {
      throw new ApiError(404, "User not found");
    }
    match.owner = new mongoose.Types.ObjectId(userId);
  }

  const pipeline = [{ $match: match }];
  if (query?.trim()) {
    pipeline.push({
      $match: {
        $or: [
          { tittle: { $regex: query.trim(), $options: "i" } },
          { description: { $regex: query.trim(), $options: "i" } },
        ],
      },
    });
  }
  pipeline.push({ $sort: { [sortField]: sortOrder } });

  const videos = await Video.aggregatePaginate(Video.aggregate(pipeline), {
    page: pageNumber,
    limit: limitNumber,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, videos, "Videos fetched successfully"));
});

const publishAVideo = asyncHandler(async (req, res) => {
  const { title, description } = req.body;
  const videoPath = req.files?.videoFile?.[0]?.path;
  const thumbnailPath = req.files?.thumbnail?.[0]?.path;

  if (!title?.trim() || !description?.trim()) {
    throw new ApiError(400, "Title and description are required");
  }
  if (!videoPath || !thumbnailPath) {
    throw new ApiError(400, "Video file and thumbnail are required");
  }

  const [videoUpload, thumbnailUpload] = await Promise.all([
    uploadOnCloudinary(videoPath),
    uploadOnCloudinary(thumbnailPath),
  ]);
  if (!videoUpload?.url || !thumbnailUpload?.url) {
    throw new ApiError(500, "Error uploading video or thumbnail");
  }

  const video = await Video.create({
    videoFile: videoUpload.url,
    thumbnail: thumbnailUpload.url,
    tittle: title.trim(),
    description: description.trim(),
    duration: videoUpload.duration || 0,
    owner: req.user._id,
  });

  return res.status(201).json(new ApiResponse(201, video, "Video published successfully"));
});

const getVideoById = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const video = await Video.findOneAndUpdate(
    { _id: videoId, isPublished: true },
    { $inc: { views: 1 } },
    { new: true }
  ).populate("owner", "username fullName avatar");

  if (!video) {
    throw new ApiError(404, "Video not found");
  }

  return res.status(200).json(new ApiResponse(200, video, "Video fetched successfully"));
});

const updateVideo = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const updates = {};
  const { title, description } = req.body;
  if (title !== undefined) {
    if (!title.trim()) throw new ApiError(400, "Title cannot be empty");
    updates.tittle = title.trim();
  }
  if (description !== undefined) {
    if (!description.trim()) throw new ApiError(400, "Description cannot be empty");
    updates.description = description.trim();
  }
  if (req.file?.path) {
    const thumbnail = await uploadOnCloudinary(req.file.path);
    if (!thumbnail?.url) throw new ApiError(500, "Error uploading thumbnail");
    updates.thumbnail = thumbnail.url;
  }
  if (!Object.keys(updates).length) {
    throw new ApiError(400, "At least one field is required to update");
  }

  const video = await Video.findOneAndUpdate(
    { _id: videoId, owner: req.user._id },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!video) throw new ApiError(404, "Video not found or unauthorized");

  return res.status(200).json(new ApiResponse(200, video, "Video updated successfully"));
});

const deleteVideo = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const video = await Video.findOneAndDelete({ _id: videoId, owner: req.user._id });
  if (!video) throw new ApiError(404, "Video not found or unauthorized");

  return res.status(200).json(new ApiResponse(200, video, "Video deleted successfully"));
});

const togglePublishStatus = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const video = await Video.findOne({ _id: videoId, owner: req.user._id });
  if (!video) throw new ApiError(404, "Video not found or unauthorized");

  video.isPublished = !video.isPublished;
  await video.save({ validateBeforeSave: false });
  return res.status(200).json(new ApiResponse(200, video, "Video publish status updated"));
});

export {
  getAllVideos,
  publishAVideo,
  getVideoById,
  updateVideo,
  deleteVideo,
  togglePublishStatus,
};
