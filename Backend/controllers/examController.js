import crypto from "crypto"
import Exam from "../models/Exam.js"
import Resume from "../models/Resume.js"
import { generateExamQuestions, evaluateExamSubmission, analyzeCodeComplexityAndQuality } from "../ai/examAiService.js"
import { runCode, runJsCode } from "../helpers/codeRunner.js"
import { generateOfferLetterPdf } from "../utils/generateOfferLetterPdf.js"
import {
    sendExamInviteEmail,
    sendHiringConfirmationEmail,
    sendVideoInterviewInviteEmail,
    sendShortlistNoticeEmail,
    sendRound1PassedEmail,
    sendOfferLetterEmail
} from "../utils/sendEmail.js"

/**
 * Toggle CV Shortlist status for a candidate
 */
export const toggleShortlist = async (req, res) => {
    try {
        const { resumeId } = req.params
        const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })

        if (!resume) {
            return res.status(404).json({ success: false, message: "Resume not found" })
        }

        resume.isShortlisted = !resume.isShortlisted
        if (resume.isShortlisted && resume.hiringStatus === "none") {
            resume.hiringStatus = "shortlisted"
        }
        await resume.save()

        res.json({
            success: true,
            isShortlisted: resume.isShortlisted,
            message: resume.isShortlisted ? "Candidate shortlisted successfully!" : "Candidate removed from shortlist."
        })
    } catch (error) {
        console.error("Toggle shortlist error:", error)
        res.status(500).json({ success: false, message: "Error updating shortlist status" })
    }
}

/**
 * Send Exam Invite Email with 24-hour token link to candidate
 */
export const sendExamInvite = async (req, res) => {
    try {
        const { resumeId } = req.params
        const { candidateEmail } = req.body

        const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })
        if (!resume) {
            return res.status(404).json({ success: false, message: "Resume not found" })
        }

        const emailToSend = candidateEmail?.trim() || resume.email || "candidate@example.com"
        resume.email = emailToSend
        resume.isShortlisted = true

        // Generate unique crypto token for 24-hour access link
        const token = crypto.randomBytes(24).toString("hex")
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

        // Generate AI-tailored exam questions based on CV text & skills
        console.log(`Generating AI exam questions for candidate: ${resume.name}...`)
        const questions = await generateExamQuestions(
            resume.resumeText || "",
            resume.skills || [],
            resume.roleCategory || "Software Engineering"
        )

        const exam = await Exam.create({
            resume: resume._id,
            user: req.user._id,
            candidateEmail: emailToSend,
            candidateName: resume.name || "Candidate",
            token,
            expiresAt,
            questions,
            status: "pending"
        })

        resume.latestExam = exam._id
        resume.examStatus = "invited"
        resume.hiringStatus = "exam_invited"
        await resume.save()

        // Frontend URL host
        const host = req.get("origin") || req.get("referer") || "http://localhost:5173"
        const cleanHost = host.replace(/\/$/, "")
        const examLink = `${cleanHost}/exam/${token}`

        // Send Email
        await sendExamInviteEmail({
            to: emailToSend,
            candidateName: resume.name || "Candidate",
            examLink,
            expiresAt
        })

        res.json({
            success: true,
            examId: exam._id,
            token,
            examLink,
            expiresAt,
            message: `Exam invite successfully sent to ${emailToSend}! Link is valid for 24 hours.`
        })
    } catch (error) {
        console.error("Send exam invite error:", error)
        res.status(500).json({ success: false, message: "Error sending exam invite email" })
    }
}

/**
 * Send Exam Invites in Batch to all Shortlisted Candidates
 */
export const sendBatchExamInvites = async (req, res) => {
    try {
        const shortlistedResumes = await Resume.find({ user: req.user._id, isShortlisted: true })
        if (shortlistedResumes.length === 0) {
            return res.status(400).json({ success: false, message: "No shortlisted candidates found to invite." })
        }

        let sentCount = 0
        const host = req.get("origin") || req.get("referer") || "http://localhost:5173"
        const cleanHost = host.replace(/\/$/, "")

        for (const resume of shortlistedResumes) {
            const emailToSend = resume.email || `${resume.name.toLowerCase().replace(/\s+/g, ".")}@example.com`
            const token = crypto.randomBytes(24).toString("hex")
            const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

            const questions = await generateExamQuestions(
                resume.resumeText || "",
                resume.skills || [],
                resume.roleCategory || "Software Engineering"
            )

            const exam = await Exam.create({
                resume: resume._id,
                user: req.user._id,
                candidateEmail: emailToSend,
                candidateName: resume.name || "Candidate",
                token,
                expiresAt,
                questions,
                status: "pending"
            })

            resume.latestExam = exam._id
            resume.examStatus = "invited"
            resume.hiringStatus = "exam_invited"
            await resume.save()

            const examLink = `${cleanHost}/exam/${token}`
            await sendExamInviteEmail({
                to: emailToSend,
                candidateName: resume.name || "Candidate",
                examLink,
                expiresAt
            })

            sentCount++
        }

        res.json({
            success: true,
            sentCount,
            message: `Successfully generated AI exams and sent invitations to ${sentCount} shortlisted candidate(s)!`
        })
    } catch (error) {
        console.error("Batch exam invite error:", error)
        res.status(500).json({ success: false, message: "Error processing batch exam invites" })
    }
}

/**
 * Verify Exam Token (Public endpoint for candidate)
 */
export const verifyExamToken = async (req, res) => {
    try {
        const { token } = req.params
        const exam = await Exam.findOne({ token })

        if (!exam) {
            return res.status(404).json({ success: false, message: "Invalid or non-existent exam link." })
        }

        // Check 24-hour expiration
        if (new Date() > new Date(exam.expiresAt)) {
            exam.status = "expired"
            await exam.save()
            return res.status(410).json({
                success: false,
                isExpired: true,
                message: "This exam invitation link has EXPIRED after 24 hours. Please contact HR for a new invite."
            })
        }

        if (exam.status === "completed") {
            return res.json({
                success: true,
                isCompleted: true,
                candidateName: exam.candidateName,
                score: exam.score,
                submittedAt: exam.timer?.submittedAt,
                message: "Exam has already been submitted."
            })
        }

        // Hide answer keys from candidate payload
        const sanitizedQuestions = exam.questions.map((q) => {
            const copy = { ...q.toObject() }
            delete copy.correctOptionIndex
            if (copy.testCases) {
                copy.testCases = copy.testCases.map((tc) => ({
                    input: tc.input,
                    expectedOutput: tc.expectedOutput,
                    description: tc.description
                }))
            }
            return copy
        })

        res.json({
            success: true,
            candidateName: exam.candidateName,
            status: exam.status,
            expiresAt: exam.expiresAt,
            totalMinutes: exam.timer?.totalMinutes || 10,
            startedAt: exam.timer?.startedAt || null,
            questions: sanitizedQuestions
        })
    } catch (error) {
        console.error("Verify token error:", error)
        res.status(500).json({ success: false, message: "Error verifying exam link" })
    }
}

/**
 * Start Exam Timer
 */
export const startExam = async (req, res) => {
    try {
        const { token } = req.params
        const exam = await Exam.findOne({ token })

        if (!exam) {
            return res.status(404).json({ success: false, message: "Exam not found" })
        }

        if (new Date() > new Date(exam.expiresAt)) {
            exam.status = "expired"
            await exam.save()
            return res.status(410).json({ success: false, message: "Exam link expired" })
        }

        if (!exam.timer.startedAt) {
            exam.timer.startedAt = new Date()
            exam.status = "in_progress"
            await exam.save()

            await Resume.findByIdAndUpdate(exam.resume, { examStatus: "in_progress" })
        }

        res.json({
            success: true,
            startedAt: exam.timer.startedAt,
            totalMinutes: exam.timer.totalMinutes || 10
        })
    } catch (error) {
        console.error("Start exam error:", error)
        res.status(500).json({ success: false, message: "Error starting exam" })
    }
}

/**
 * Sandboxed Code Execution against test cases
 */
export const runCodeTest = async (req, res) => {
    try {
        const { code, testCases, language } = req.body

        if (!code || typeof code !== "string") {
            return res.status(400).json({ success: false, message: "Code string required" })
        }

        const testResults = runCode(code, testCases || [], language || "javascript")

        const passedCount = testResults.filter((r) => r.passed).length

        res.json({
            success: true,
            totalTestCases: testResults.length,
            passedCount,
            testResults
        })
    } catch (error) {
        console.error("Run code test error:", error)
        res.status(500).json({ success: false, message: "Execution error during test case run" })
    }
}

/**
 * Submit Exam Answers & Code Solutions
 */
export const submitExam = async (req, res) => {
    try {
        const { token } = req.params
        const { answers, codeSubmissions, proctoringMetrics } = req.body

        const exam = await Exam.findOne({ token })
        if (!exam) {
            return res.status(404).json({ success: false, message: "Exam not found" })
        }

        if (exam.status === "completed") {
            return res.json({ success: true, message: "Exam already submitted", score: exam.score })
        }

        exam.answers = answers || {}
        
        // Evaluate candidate code submissions against test cases & perform AI analysis
        const evaluatedCodeSubmissions = []
        if (Array.isArray(codeSubmissions)) {
            for (const sub of codeSubmissions) {
                const questionObj = exam.questions.find((q) => q.id === sub.questionId)
                const testCases = questionObj?.testCases || []
                const testResults = runJsCode(sub.code || "", testCases)

                // Calculate average execution time in ms
                const totalExecTime = testResults.reduce((acc, tr) => acc + (tr.executionTimeMs || 0), 0)
                const avgExecTime = testResults.length > 0 ? Math.round((totalExecTime / testResults.length) * 100) / 100 : 0

                // Perform AI complexity, code quality, and plagiarism analysis
                const aiAnalysisObj = await analyzeCodeComplexityAndQuality(sub.code || "", questionObj?.questionText || "")

                evaluatedCodeSubmissions.push({
                    questionId: sub.questionId,
                    language: sub.language || "javascript",
                    code: sub.code,
                    executionTimeMs: avgExecTime,
                    timeComplexity: aiAnalysisObj.timeComplexity,
                    spaceComplexity: aiAnalysisObj.spaceComplexity,
                    codeQualityScore: aiAnalysisObj.codeQualityScore,
                    plagiarismFlag: aiAnalysisObj.plagiarismFlag,
                    plagiarismConfidence: aiAnalysisObj.plagiarismConfidence,
                    aiAnalysis: aiAnalysisObj.aiAnalysis,
                    testResults
                })
            }
        }
        exam.codeSubmissions = evaluatedCodeSubmissions

        // AI Evaluation & Grading
        const evalResult = await evaluateExamSubmission(exam.questions, answers || {}, evaluatedCodeSubmissions)

        exam.score = evalResult.score
        exam.aiFeedback = evalResult.aiFeedback
        exam.status = "completed"
        exam.timer.submittedAt = new Date()

        if (proctoringMetrics) {
            exam.tabSwitchCount = Math.max(exam.tabSwitchCount || 0, proctoringMetrics.tabSwitchCount || 0)
            exam.webcamViolationCount = Math.max(exam.webcamViolationCount || 0, proctoringMetrics.webcamViolationCount || 0)
        }

        const tabPenalty = (exam.tabSwitchCount || 0) * 10
        const pastePenalty = (exam.pasteCount || 0) * 15
        const fsPenalty = (exam.fullscreenExitCount || 0) * 15
        const webcamPenalty = (exam.webcamViolationCount || 0) * 15
        const otherLogsCount = (exam.proctoringLogs || []).filter((l) =>
            ["RIGHT_CLICK", "RESTRICTED_KEY", "COPY_ATTEMPT"].includes(l.eventType)
        ).length
        const totalDeduction = tabPenalty + pastePenalty + fsPenalty + webcamPenalty + otherLogsCount * 5
        exam.integrityScore = Math.max(0, 100 - totalDeduction)

        await exam.save()

        // Update candidate resume
        await Resume.findByIdAndUpdate(exam.resume, {
            examStatus: "completed",
            examScore: evalResult.score,
            hiringStatus: evalResult.score >= 50 ? "exam_completed" : "exam_completed"
        })

        res.json({
            success: true,
            score: evalResult.score,
            integrityScore: exam.integrityScore,
            aiFeedback: evalResult.aiFeedback,
            message: "Exam submitted successfully! Evaluation complete."
        })
    } catch (error) {
        console.error("Submit exam error:", error)
        res.status(500).json({ success: false, message: "Error submitting exam" })
    }
}

/**
 * Get Exam Results for HR Dashboard
 */
export const getExamByResumeId = async (req, res) => {
    try {
        const { resumeId } = req.params
        const exam = await Exam.findOne({ resume: resumeId }).sort({ createdAt: -1 })

        if (!exam) {
            return res.json({ success: true, exam: null, message: "No exam records found for candidate" })
        }

        res.json({
            success: true,
            exam
        })
    } catch (error) {
        console.error("Get exam details error:", error)
        res.status(500).json({ success: false, message: "Error fetching exam details" })
    }
}

/**
 * Update Candidate Interview Status
 */
export const updateInterviewStatus = async (req, res) => {
    try {
        const { examId } = req.params
        const { interviewStatus, interviewNotes } = req.body

        const exam = await Exam.findById(examId)
        if (!exam) {
            return res.status(404).json({ success: false, message: "Exam not found" })
        }

        exam.interviewStatus = interviewStatus || exam.interviewStatus
        if (interviewNotes) exam.interviewNotes = interviewNotes
        await exam.save()

        const resume = await Resume.findById(exam.resume)
        if (resume) {
            if (interviewStatus === "passed") {
                resume.hiringStatus = "interview_scheduled"
            } else if (interviewStatus === "failed") {
                resume.hiringStatus = "rejected"
            }
            await resume.save()
        }

        res.json({
            success: true,
            interviewStatus: exam.interviewStatus,
            message: "Interview status updated successfully!"
        })
    } catch (error) {
        console.error("Update interview error:", error)
        res.status(500).json({ success: false, message: "Error updating interview status" })
    }
}

/**
 * Send Selection / Hiring Confirmation Email
 */
export const sendConfirmation = async (req, res) => {
    try {
        const { resumeId } = req.params
        const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })

        if (!resume) {
            return res.status(404).json({ success: false, message: "Resume not found" })
        }

        const recipientEmail = resume.email || req.body.email || "candidate@example.com"
        const candidateRole = req.body.roleCategory || resume.roleCategory || "Software Engineer"
        const candidateName = resume.name || "Candidate"

        let pdfBuffer = null
        try {
            pdfBuffer = await generateOfferLetterPdf({
                candidateName,
                candidateEmail: recipientEmail,
                roleCategory: candidateRole,
                ctc: req.body.ctc || "As per discussion",
                joiningDate: req.body.joiningDate || "Immediate",
                hrMessage: req.body.hrMessage || ""
            })
        } catch (pdfErr) {
            console.error("Error generating PDF offer letter in sendConfirmation:", pdfErr)
        }

        await sendHiringConfirmationEmail({
            to: recipientEmail,
            candidateName,
            roleCategory: candidateRole,
            pdfBuffer
        })

        resume.hiringStatus = "hired"
        await resume.save()

        res.json({
            success: true,
            message: `Hiring confirmation & PDF Offer Letter email successfully sent to ${recipientEmail}!`
        })
    } catch (error) {
        console.error("Send confirmation email error:", error)
        res.status(500).json({ success: false, message: "Error sending confirmation email" })
    }
}

const generateInstantMeetLink = (token) => {
    const cleanToken = token ? token.slice(0, 12) : crypto.randomBytes(6).toString("hex")
    return `https://meet.jit.si/TalentAI-Interview-${cleanToken}`
}

/**
 * Send / Resend Live Video Interview Email & Join Link to Candidate
 */
export const sendVideoInterviewInvite = async (req, res) => {
    try {
        const { resumeId } = req.params
        const { candidateEmail, customMeetUrl, isResend, scheduledDate, scheduledTime } = req.body

        const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })
        if (!resume) {
            return res.status(404).json({ success: false, message: "Candidate record not found" })
        }

        const emailToSend = candidateEmail?.trim() || resume.email
        if (!emailToSend) {
            return res.status(400).json({ success: false, message: "Candidate email required" })
        }

        resume.email = emailToSend

        let exam = await Exam.findOne({ resume: resume._id }).sort({ createdAt: -1 })
        if (!exam) {
            const token = crypto.randomBytes(24).toString("hex")
            exam = await Exam.create({
                resume: resume._id,
                user: req.user._id,
                candidateEmail: emailToSend,
                candidateName: resume.name || "Candidate",
                token,
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                questions: [],
                status: "pending"
            })
        }

        const interviewToken = crypto.randomBytes(24).toString("hex")
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days validity for scheduled meeting
        const meetLink = customMeetUrl?.trim() || `https://meet.jit.si/TalentAI-Interview-${resume._id}`

        exam.meetLink = meetLink
        exam.interviewToken = interviewToken
        exam.interviewExpiresAt = expiresAt
        exam.interviewStatus = "invited"
        exam.candidateJoined = false
        await exam.save()

        resume.latestExam = exam._id
        resume.hiringStatus = "interview_scheduled"
        await resume.save()

        const host = req.get("origin") || req.get("referer") || "http://localhost:5173"
        const cleanHost = host.replace(/\/$/, "")
        const interviewLink = `${cleanHost}/interview/${interviewToken}`

        await sendVideoInterviewInviteEmail({
            to: emailToSend,
            candidateName: resume.name || "Candidate",
            interviewLink,
            meetLink,
            expiresAt,
            scheduledDate: scheduledDate || "As per scheduled time",
            scheduledTime: scheduledTime || "Confirmed by HR",
            isResend: Boolean(isResend)
        })

        res.json({
            success: true,
            interviewToken,
            interviewLink,
            meetLink,
            expiresAt,
            message: `Passed Assessment notification & Jitsi Meet interview invite emailed to ${emailToSend}!`
        })
    } catch (error) {
        console.error("Send video interview invite error:", error)
        res.status(500).json({ success: false, message: "Error sending video interview invite" })
    }
}

/**
 * Verify Interview Token for candidate live interview portal
 */
export const verifyInterviewToken = async (req, res) => {
    try {
        const { token } = req.params
        const exam = await Exam.findOne({ interviewToken: token }).populate("resume")

        if (!exam) {
            return res.status(404).json({ success: false, message: "Invalid or non-existent interview join link." })
        }

        if (exam.interviewExpiresAt && new Date() > new Date(exam.interviewExpiresAt)) {
            return res.status(410).json({
                success: false,
                isExpired: true,
                message: "This interview invitation link has EXPIRED. Please contact HR to request a new join link."
            })
        }

        res.json({
            success: true,
            candidateName: exam.candidateName,
            candidateEmail: exam.candidateEmail,
            roleCategory: exam.resume?.roleCategory || "Software Engineer",
            interviewStatus: exam.interviewStatus,
            expiresAt: exam.interviewExpiresAt,
            meetLink: exam.meetLink,
            candidateJoined: exam.candidateJoined,
            candidateJoinedAt: exam.candidateJoinedAt
        })
    } catch (error) {
        console.error("Verify interview token error:", error)
        res.status(500).json({ success: false, message: "Error verifying interview join link" })
    }
}

/**
 * Candidate Verify Email & Register Google Meet Join Event
 */
export const notifyCandidateJoinedMeet = async (req, res) => {
    try {
        const { token } = req.params
        const { email } = req.body

        const exam = await Exam.findOne({ interviewToken: token })
        if (!exam) {
            return res.status(404).json({ success: false, message: "Interview session not found" })
        }

        // Email Verification check
        if (email && email.toLowerCase().trim() !== exam.candidateEmail.toLowerCase().trim()) {
            return res.status(403).json({
                success: false,
                message: `Email mismatch! You must join using your registered candidate email address: ${exam.candidateEmail}`
            })
        }

        exam.candidateJoined = true
        exam.candidateJoinedAt = new Date()
        await exam.save()

        res.json({
            success: true,
            meetLink: exam.meetLink,
            candidateEmail: exam.candidateEmail,
            message: "Candidate email verified! Joining Google Meet session."
        })
    } catch (error) {
        console.error("Candidate joined meet error:", error)
        res.status(500).json({ success: false, message: "Error verifying candidate email for Google Meet" })
    }
}

/**
 * Generate Custom AI Questions based on HR specs (mcqCount, codingCount, roleCategory)
 */
export const generateCustomQuestions = async (req, res) => {
    try {
        const { resumeId, mcqCount = 3, codingCount = 2, roleCategory } = req.body

        let resumeText = ""
        let skills = []
        let category = roleCategory || "Software Engineering"

        if (resumeId) {
            const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })
            if (resume) {
                resumeText = resume.resumeText || ""
                skills = resume.skills || []
                category = roleCategory || resume.roleCategory || "Software Engineering"
            }
        }

        const questions = await generateExamQuestions(
            resumeText,
            skills,
            category,
            mcqCount,
            codingCount
        )

        res.json({
            success: true,
            questions
        })
    } catch (error) {
        console.error("Generate custom questions error:", error)
        res.status(500).json({ success: false, message: "Error generating custom questions" })
    }
}

/**
 * Send Configured Exam (custom duration, customized/edited questions, link expiry)
 */
export const sendConfiguredExam = async (req, res) => {
    try {
        const {
            resumeIds = [],
            questions = [],
            durationMinutes = 10,
            linkExpiryHours = 24,
            candidateEmailOverrides = {}
        } = req.body

        if (!Array.isArray(resumeIds) || resumeIds.length === 0) {
            return res.status(400).json({ success: false, message: "At least one candidate must be selected" })
        }

        const resumes = await Resume.find({ _id: { $in: resumeIds }, user: req.user._id })
        if (resumes.length === 0) {
            return res.status(404).json({ success: false, message: "No valid candidates found" })
        }

        const host = req.get("origin") || req.get("referer") || "http://localhost:5173"
        const cleanHost = host.replace(/\/$/, "")
        let sentCount = 0

        await Promise.all(resumes.map(async (resume) => {
            try {
                const emailToSend = candidateEmailOverrides[resume._id] || resume.email || `${(resume.name || "candidate").toLowerCase().replace(/\s+/g, ".")}@example.com`
                resume.email = emailToSend
                resume.isShortlisted = true

                const token = crypto.randomBytes(24).toString("hex")
                const expiresAt = new Date(Date.now() + (Number(linkExpiryHours) || 24) * 60 * 60 * 1000)

                const exam = await Exam.create({
                    resume: resume._id,
                    user: req.user._id,
                    candidateEmail: emailToSend,
                    candidateName: resume.name || "Candidate",
                    token,
                    expiresAt,
                    questions: questions,
                    timer: {
                        totalMinutes: Number(durationMinutes) || 10
                    },
                    status: "pending"
                })

                resume.latestExam = exam._id
                resume.examStatus = "invited"
                resume.hiringStatus = "exam_invited"
                await resume.save()

                const examLink = `${cleanHost}/exam/${token}`
                await sendExamInviteEmail({
                    to: emailToSend,
                    candidateName: resume.name || "Candidate",
                    examLink,
                    expiresAt
                })

                sentCount++
            } catch (candErr) {
                console.error(`Error processing configured exam email for resume ${resume._id}:`, candErr)
            }
        }))

        res.json({
            success: true,
            sentCount,
            message: `Successfully sent configured technical exam to ${sentCount} candidate(s)!`
        })
    } catch (error) {
        console.error("Send configured exam error:", error)
        res.status(500).json({ success: false, message: "Error sending configured exam emails" })
    }
}

/**
 * Send Shortlist & Scheduled Assessment Notice Email
 */
export const sendShortlistNotice = async (req, res) => {
    try {
        const { resumeIds = [], scheduledDate, scheduledTime, customNotes } = req.body

        if (!Array.isArray(resumeIds) || resumeIds.length === 0) {
            return res.status(400).json({ success: false, message: "At least one candidate must be selected" })
        }

        const resumes = await Resume.find({ _id: { $in: resumeIds }, user: req.user._id })
        let sentCount = 0

        await Promise.all(resumes.map(async (resume) => {
            try {
                const emailToSend = resume.email || `${(resume.name || "candidate").toLowerCase().replace(/\s+/g, ".")}@example.com`

                resume.isShortlisted = true
                resume.hiringStatus = "shortlisted"
                await resume.save()

                await sendShortlistNoticeEmail({
                    to: emailToSend,
                    candidateName: resume.name || "Candidate",
                    scheduledDate,
                    scheduledTime,
                    customNotes
                })
                sentCount++
            } catch (candErr) {
                console.error(`Error sending shortlist email for resume ${resume._id}:`, candErr)
            }
        }))

        res.json({
            success: true,
            sentCount,
            message: `Shortlist & assessment schedule email sent to ${sentCount} candidate(s)!`
        })
    } catch (error) {
        console.error("Send shortlist notice error:", error)
        res.status(500).json({ success: false, message: "Error sending shortlist emails" })
    }
}

/**
 * Send Technical Round 1 Passed & Interview Schedule Email
 */
export const sendRound1Passed = async (req, res) => {
    try {
        const { resumeIds = [], scheduledDate, scheduledTime, customMeetUrl } = req.body

        if (!Array.isArray(resumeIds) || resumeIds.length === 0) {
            return res.status(400).json({ success: false, message: "At least one candidate must be selected" })
        }

        const resumes = await Resume.find({ _id: { $in: resumeIds }, user: req.user._id })
        let sentCount = 0

        await Promise.all(resumes.map(async (resume) => {
            try {
                const emailToSend = resume.email || `${(resume.name || "candidate").toLowerCase().replace(/\s+/g, ".")}@example.com`

                resume.hiringStatus = "interview_scheduled"
                await resume.save()

                const meetLink = customMeetUrl?.trim() || `https://meet.jit.si/TalentAI-Interview-${resume._id}`

                await sendRound1PassedEmail({
                    to: emailToSend,
                    candidateName: resume.name || "Candidate",
                    examScore: resume.examScore,
                    scheduledDate,
                    scheduledTime,
                    meetLink
                })
                sentCount++
            } catch (candErr) {
                console.error(`Error sending Round 1 passed email for resume ${resume._id}:`, candErr)
            }
        }))

        res.json({
            success: true,
            sentCount,
            message: `Technical Round 1 Passed & Jitsi interview schedule email sent to ${sentCount} candidate(s)!`
        })
    } catch (error) {
        console.error("Send Round 1 passed email error:", error)
        res.status(500).json({ success: false, message: "Error sending Round 1 passed emails" })
    }
}

/**
 * Send Batch Direct Video Interview Link Email
 */
export const sendVideoInterviewBatch = async (req, res) => {
    try {
        const { resumeIds = [], customMeetUrl, scheduledDate, scheduledTime } = req.body

        if (!Array.isArray(resumeIds) || resumeIds.length === 0) {
            return res.status(400).json({ success: false, message: "At least one candidate must be selected" })
        }

        const resumes = await Resume.find({ _id: { $in: resumeIds }, user: req.user._id })
        if (resumes.length === 0) {
            return res.status(404).json({ success: false, message: "No valid candidates found" })
        }

        const host = req.get("origin") || req.get("referer") || "http://localhost:5173"
        const cleanHost = host.replace(/\/$/, "")
        let sentCount = 0

        await Promise.all(resumes.map(async (resume) => {
            try {
                const emailToSend = resume.email || `${(resume.name || "candidate").toLowerCase().replace(/\s+/g, ".")}@example.com`
                resume.email = emailToSend

                let exam = await Exam.findOne({ resume: resume._id }).sort({ createdAt: -1 })
                if (!exam) {
                    const token = crypto.randomBytes(24).toString("hex")
                    exam = await Exam.create({
                        resume: resume._id,
                        user: req.user._id,
                        candidateEmail: emailToSend,
                        candidateName: resume.name || "Candidate",
                        token,
                        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                        questions: [],
                        status: "pending"
                    })
                }

                const interviewToken = crypto.randomBytes(24).toString("hex")
                const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
                const meetLink = customMeetUrl?.trim() || `https://meet.jit.si/TalentAI-Interview-${resume._id}`

                exam.meetLink = meetLink
                exam.interviewToken = interviewToken
                exam.interviewExpiresAt = expiresAt
                exam.interviewStatus = "invited"
                exam.candidateJoined = false
                await exam.save()

                resume.latestExam = exam._id
                resume.hiringStatus = "interview_scheduled"
                await resume.save()

                const interviewLink = `${cleanHost}/interview/${interviewToken}`

                await sendVideoInterviewInviteEmail({
                    to: emailToSend,
                    candidateName: resume.name || "Candidate",
                    interviewLink,
                    meetLink,
                    expiresAt,
                    scheduledDate: scheduledDate || "As per scheduled time",
                    scheduledTime: scheduledTime || "Confirmed by HR",
                    isResend: false
                })
                sentCount++
            } catch (candErr) {
                console.error(`Failed to send video interview link to candidate ${resume._id}:`, candErr)
            }
        }))

        res.json({
            success: true,
            sentCount,
            message: `Successfully sent video interview link to ${sentCount} candidate(s)!`
        })
    } catch (error) {
        console.error("Send video interview batch error:", error)
        res.status(500).json({ success: false, message: "Error sending video interview emails" })
    }
}

/**
 * Send Official Offer Letter Email
 */
export const sendOfferLetter = async (req, res) => {
    try {
        const { resumeIds = [], roleCategory, ctc, joiningDate, hrMessage } = req.body

        if (!Array.isArray(resumeIds) || resumeIds.length === 0) {
            return res.status(400).json({ success: false, message: "At least one candidate must be selected" })
        }

        const resumes = await Resume.find({ _id: { $in: resumeIds }, user: req.user._id })
        let sentCount = 0

        await Promise.all(resumes.map(async (resume) => {
            try {
                const emailToSend = resume.email || `${(resume.name || "candidate").toLowerCase().replace(/\s+/g, ".")}@example.com`
                const candidateName = resume.name || "Candidate"
                const candidateRole = roleCategory || resume.roleCategory || "Software Engineer"

                resume.hiringStatus = "hired"
                await resume.save()

                let pdfBuffer = null
                try {
                    pdfBuffer = await generateOfferLetterPdf({
                        candidateName,
                        candidateEmail: emailToSend,
                        roleCategory: candidateRole,
                        ctc: ctc || "As per discussion",
                        joiningDate: joiningDate || "Immediate",
                        hrMessage: hrMessage || ""
                    })
                } catch (pdfErr) {
                    console.error("Error generating PDF offer letter for candidate:", candidateName, pdfErr)
                }

                await sendOfferLetterEmail({
                    to: emailToSend,
                    candidateName,
                    roleCategory: candidateRole,
                    ctc,
                    joiningDate,
                    hrMessage,
                    pdfBuffer
                })
                sentCount++
            } catch (candErr) {
                console.error(`Error sending offer letter for resume ${resume._id}:`, candErr)
            }
        }))

        res.json({
            success: true,
            sentCount,
            message: `Official Offer Letter PDF email successfully sent to ${sentCount} candidate(s)!`
        })
    } catch (error) {
        console.error("Send offer letter error:", error)
        res.status(500).json({ success: false, message: "Error sending offer letter emails" })
    }
}

/**
 * Download / Preview Official Offer Letter PDF for Candidate
 */
export const downloadOfferLetter = async (req, res) => {
    try {
        const { resumeId } = req.params
        const { roleCategory, ctc, joiningDate, hrMessage } = req.query

        const resume = await Resume.findOne({ _id: resumeId, user: req.user._id })
        if (!resume) {
            return res.status(404).json({ success: false, message: "Candidate resume not found" })
        }

        const candidateName = resume.name || "Candidate"
        const role = roleCategory || resume.roleCategory || "Software Engineer"

        const pdfBuffer = await generateOfferLetterPdf({
            candidateName,
            candidateEmail: resume.email || "",
            roleCategory: role,
            ctc: ctc || "As per discussion",
            joiningDate: joiningDate || "Immediate",
            hrMessage: hrMessage || ""
        })

        const fileName = `Official_Offer_Letter_${candidateName.replace(/\s+/g, "_")}.pdf`

        res.setHeader("Content-Type", "application/pdf")
        res.setHeader("Content-Disposition", `inline; filename="${fileName}"`)
        res.setHeader("Content-Length", pdfBuffer.length)
        return res.send(pdfBuffer)
    } catch (error) {
        console.error("Download offer letter PDF error:", error)
        res.status(500).json({ success: false, message: "Error generating Offer Letter PDF" })
    }
}

/**
 * Log Anti-Cheating & Proctoring Event from Candidate Browser
 */
export const logProctoringEvent = async (req, res) => {
    try {
        const { token } = req.params
        const { eventType, details, imageData } = req.body

        if (!eventType) {
            return res.status(400).json({ success: false, message: "eventType is required" })
        }

        const exam = await Exam.findOne({ token })
        if (!exam) {
            return res.status(404).json({ success: false, message: "Exam session not found" })
        }

        if (exam.status === "completed" || exam.status === "expired") {
            return res.json({ success: true, message: "Exam session inactive" })
        }

        // Update counters
        if (eventType === "TAB_SWITCH" || eventType === "WINDOW_BLUR") {
            exam.tabSwitchCount = (exam.tabSwitchCount || 0) + 1
        } else if (eventType === "PASTE_ATTEMPT") {
            exam.pasteCount = (exam.pasteCount || 0) + 1
        } else if (eventType === "EXIT_FULLSCREEN") {
            exam.fullscreenExitCount = (exam.fullscreenExitCount || 0) + 1
        } else if (
            eventType === "WEBCAM_VIOLATION" ||
            eventType === "FACE_NOT_DETECTED" ||
            eventType === "WEBCAM_DENIED" ||
            eventType === "WEBCAM_OFF"
        ) {
            exam.webcamViolationCount = (exam.webcamViolationCount || 0) + 1
        }

        // Save webcam image snapshot if provided
        if (imageData && typeof imageData === "string") {
            exam.proctoringSnapshots.push({
                timestamp: new Date(),
                imageData,
                flagReason: details || eventType
            })
        }

        // Push log entry
        exam.proctoringLogs.push({
            eventType,
            timestamp: new Date(),
            details: details || ""
        })

        // Recalculate integrity score (100 base)
        const tabPenalty = (exam.tabSwitchCount || 0) * 10
        const pastePenalty = (exam.pasteCount || 0) * 15
        const fsPenalty = (exam.fullscreenExitCount || 0) * 15
        const webcamPenalty = (exam.webcamViolationCount || 0) * 15
        const otherLogsCount = exam.proctoringLogs.filter(l => ["RIGHT_CLICK", "RESTRICTED_KEY", "COPY_ATTEMPT"].includes(l.eventType)).length
        const otherPenalty = otherLogsCount * 5

        const totalDeduction = tabPenalty + pastePenalty + fsPenalty + webcamPenalty + otherPenalty
        exam.integrityScore = Math.max(0, 100 - totalDeduction)

        await exam.save()

        res.json({
            success: true,
            integrityScore: exam.integrityScore,
            tabSwitchCount: exam.tabSwitchCount,
            webcamViolationCount: exam.webcamViolationCount,
            pasteCount: exam.pasteCount,
            fullscreenExitCount: exam.fullscreenExitCount
        })
    } catch (error) {
        console.error("Log proctoring event error:", error)
        res.status(500).json({ success: false, message: "Error logging proctoring event" })
    }
}
