import { useState, useEffect, useRef } from "react"
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Document, Page, pdfjs } from "react-pdf"
import axios from "axios"
import { motion, AnimatePresence } from "framer-motion"
import jsPDF from "jspdf"
import html2canvas from "html2canvas"
import {
  ArrowLeft,
  GraduationCap,
  Award,
  Sparkles,
  ExternalLink,
  FileText,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Mail,
  Send,
  Video,
  UserCheck,
  RefreshCw,
  FileCheck,
  Trash2,
  Calendar,
  Clock,
  X,
  Sliders,
  Plus,
  Edit3,
  Code2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ShieldAlert,
  AlertTriangle,
  Camera,
  Download
} from "lucide-react"

import InterviewModal from "../components/InterviewModal"
import ConfirmModal from "../components/ConfirmModal"
import { getBackendUrl } from "../utils/api"
import { toast } from "react-hot-toast"

import "react-pdf/dist/Page/AnnotationLayer.css"
import "react-pdf/dist/Page/TextLayer.css"

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`
pdfjs.GlobalWorkerOptions.standardFontDataUrl = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/standard_fonts/`

const CandidateDetails = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { id: routeId } = useParams()
  const [searchParams] = useSearchParams()

  const initialResume = location.state
  const candidateId = routeId || searchParams.get("id") || (initialResume?._id) || localStorage.getItem("talent_ai_active_candidate_id")
  const [rightTab, setRightTab] = useState("pdf")

  const [resume, setResume] = useState(initialResume)
  const [loadingCandidate, setLoadingCandidate] = useState(!initialResume && Boolean(candidateId))
  const [numPages, setNumPages] = useState(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [scale, setScale] = useState(1.0)
  const [pdfError, setPdfError] = useState(false)
  const [viewMode, setViewMode] = useState("canvas") // 'canvas' | 'native' | 'text'

  // Recruitment Action States
  const [candidateEmail, setCandidateEmail] = useState(initialResume?.email || "")
  const [actionLoading, setActionLoading] = useState(false)
  const [deletingResume, setDeletingResume] = useState(false)
  const [examData, setExamData] = useState(null)
  const [selectedSnapshot, setSelectedSnapshot] = useState(null)
  const [isInterviewOpen, setIsInterviewOpen] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const reportRef = useRef(null)

  const handleDownloadPdfReport = async () => {
    if (!reportRef.current) return
    setExportingPdf(true)
    const toastId = toast.loading("Generating Candidate Evaluation PDF Report...")
    try {
      const element = reportRef.current
      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: "#0F1012",
        useCORS: true,
        logging: false
      })
      const imgData = canvas.toDataURL("image/png")
      const pdf = new jsPDF("p", "mm", "a4")
      const imgWidth = 210
      const pageHeight = 295
      const imgHeight = (canvas.height * imgWidth) / canvas.width
      let heightLeft = imgHeight
      let position = 0

      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight)
      heightLeft -= pageHeight

      while (heightLeft > 0) {
        position = heightLeft - imgHeight
        pdf.addPage()
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight)
        heightLeft -= pageHeight
      }

      const fileName = `${(resume?.name || "Candidate").replace(/\s+/g, "_")}_TalentAI_Report.pdf`
      pdf.save(fileName)
      toast.success("PDF Evaluation Report downloaded successfully!", { id: toastId })
    } catch (err) {
      console.error("PDF generation error:", err)
      toast.error("Error generating PDF report: " + err.message, { id: toastId })
    } finally {
      setExportingPdf(false)
    }
  }

  // 5 STAGE ACTION MODAL STATES
  const [activeModal, setActiveModal] = useState(null) // 'shortlist' | 'exam_config' | 'round1_passed' | 'interview' | 'offer'

  // 1. Shortlist Notice Form
  const [shortlistForm, setShortlistForm] = useState({
    scheduledDate: "",
    scheduledTime: "",
    customNotes: ""
  })

  // 2. Exam Configurator Form & Question Editor State
  const [examConfig, setExamConfig] = useState({
    durationMinutes: 15,
    mcqCount: 3,
    codingCount: 2,
    linkExpiryHours: 24,
    roleCategory: "Software Engineering"
  })
  const [examQuestions, setExamQuestions] = useState([])
  const [generatingAiQuestions, setGeneratingAiQuestions] = useState(false)

  // 3. Round 1 Passed Form
  const [round1Form, setRound1Form] = useState({
    scheduledDate: "",
    scheduledTime: "",
    customMeetUrl: ""
  })

  // 4. Video Interview Form
  const [interviewForm, setInterviewForm] = useState({
    scheduledDate: "",
    scheduledTime: "",
    customMeetUrl: ""
  })

  // 5. Offer Letter Form
  const [offerForm, setOfferForm] = useState({
    roleCategory: "Software Engineer",
    ctc: "12 LPA",
    joiningDate: "",
    hrMessage: ""
  })

  // Save active candidate ID to localStorage for seamless refresh persistence
  useEffect(() => {
    if (resume?._id) {
      localStorage.setItem("talent_ai_active_candidate_id", resume._id)
    }
  }, [resume?._id])

  // Fetch candidate details by ID on refresh or fallback to latest candidate in workspace
  useEffect(() => {
    if (!resume && candidateId) {
      fetchCandidateById(candidateId)
    } else if (!resume && !candidateId) {
      fetchLatestCandidate()
    }
  }, [candidateId, resume])

  const fetchCandidateById = async (id) => {
    try {
      setLoadingCandidate(true)
      const backendUrl = getBackendUrl()
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const res = await axios.get(`${backendUrl}/resumes/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (res.data.success && res.data.resume) {
        setResume(res.data.resume)
        setCandidateEmail(res.data.resume.email || "")
      }
    } catch (err) {
      console.error("Fetch candidate by ID error:", err)
    } finally {
      setLoadingCandidate(false)
    }
  }

  const fetchLatestCandidate = async () => {
    try {
      setLoadingCandidate(true)
      const backendUrl = getBackendUrl()
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const res = await axios.get(`${backendUrl}/resumes`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (res.data.success && res.data.resumes && res.data.resumes.length > 0) {
        const first = res.data.resumes[0]
        setResume(first)
        setCandidateEmail(first.email || "")
      }
    } catch (err) {
      console.error("Fetch latest candidate error:", err)
    } finally {
      setLoadingCandidate(false)
    }
  }

  useEffect(() => {
    if (!candidateEmail && resume?.resumeText) {
      const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi
      const matches = resume.resumeText.match(emailRegex)
      if (matches && matches.length > 0) {
        const autofetched = matches.find(e => !e.toLowerCase().includes("example.com")) || matches[0]
        if (autofetched) {
          setCandidateEmail(autofetched.toLowerCase().trim())
        }
      }
    }
  }, [candidateEmail, resume?.resumeText])

  useEffect(() => {
    if (resume?._id) {
      setPdfError(false)
      fetchExamData()
    }
  }, [resume?._id])

  const fetchExamData = async () => {
    try {
      const backendUrl = getBackendUrl()
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const res = await axios.get(`${backendUrl}/api/exams/resume/${resume._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (res.data.success && res.data.exam) {
        setExamData(res.data.exam)
        setResume((prev) => ({
          ...prev,
          examStatus: res.data.exam.status,
          examScore: res.data.exam.score,
          interviewStatus: res.data.exam.interviewStatus || prev.interviewStatus
        }))
      }
    } catch (err) {
      // Exam record not generated yet
    }
  }

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const handleDeleteResume = () => {
    setShowDeleteConfirm(true)
  }

  const executeDeleteResume = async () => {
    setDeletingResume(true)
    try {
      const backendUrl = getBackendUrl()
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      await axios.delete(`${backendUrl}/resumes/${resume._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      localStorage.removeItem("talent_ai_candidate_id")
      toast.success("Resume removed from database permanently.")
      setShowDeleteConfirm(false)
      navigate("/")
    } catch (err) {
      toast.error("Error deleting resume: " + (err.response?.data?.message || err.message))
    } finally {
      setDeletingResume(false)
    }
  }

  // -------------------------------------------------------------
  // STAGE HANDLERS FOR INDIVIDUAL CANDIDATE
  // -------------------------------------------------------------
  const handleOpenStageModal = (modalType) => {
    setActiveModal(modalType)
    if (modalType === "exam_config" && examQuestions.length === 0) {
      handleGenerateAiQuestions()
    }
  }

  // Stage 1: Shortlist Notice
  const handleSendShortlistNotice = async () => {
    try {
      setActionLoading(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/send-shortlist-notice`,
        {
          resumeIds: [resume._id],
          scheduledDate: shortlistForm.scheduledDate,
          scheduledTime: shortlistForm.scheduledTime,
          customNotes: shortlistForm.customNotes
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.success(res.data.message || "Shortlist notice sent successfully!")
      setActiveModal(null)
      setResume((prev) => ({ ...prev, isShortlisted: true, hiringStatus: "shortlisted" }))
    } catch (err) {
      toast.error("Error sending shortlist email: " + (err.response?.data?.message || err.message))
    } finally {
      setActionLoading(false)
    }
  }

  // Stage 2: AI Exam Configurator & Editor
  const handleGenerateAiQuestions = async () => {
    try {
      setGeneratingAiQuestions(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/generate-custom-questions`,
        {
          resumeId: resume._id,
          mcqCount: examConfig.mcqCount,
          codingCount: examConfig.codingCount,
          roleCategory: examConfig.roleCategory || resume.roleCategory
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setExamQuestions(res.data.questions || [])
    } catch (err) {
      toast.error("Error generating AI exam questions: " + (err.response?.data?.message || err.message))
    } finally {
      setGeneratingAiQuestions(false)
    }
  }

  const handleAddCustomMcq = () => {
    const newMcq = {
      id: `q_${Date.now()}`,
      type: "mcq",
      questionText: "Custom Technical Question",
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctOptionIndex: 0
    }
    setExamQuestions([...examQuestions, newMcq])
  }

  const handleAddCustomCoding = () => {
    const newCoding = {
      id: `q_${Date.now()}`,
      type: "coding",
      questionText: "Problem: Algorithmic Challenge. Write a function to solve the problem.",
      starterCode: "function solution(arr) {\n  // Write solution here\n  return arr;\n}",
      testCases: [{ input: "[1, 2, 3]", expectedOutput: "6", description: "Basic test case" }]
    }
    setExamQuestions([...examQuestions, newCoding])
  }

  const handleUpdateQuestionText = (index, text) => {
    const updated = [...examQuestions]
    updated[index].questionText = text
    setExamQuestions(updated)
  }

  const handleUpdateMcqOption = (qIdx, optIdx, text) => {
    const updated = [...examQuestions]
    if (!updated[qIdx].options) updated[qIdx].options = ["", "", "", ""]
    updated[qIdx].options[optIdx] = text
    setExamQuestions(updated)
  }

  const handleUpdateCorrectOption = (qIdx, optIdx) => {
    const updated = [...examQuestions]
    updated[qIdx].correctOptionIndex = optIdx
    setExamQuestions(updated)
  }

  const handleUpdateCodingStarter = (index, code) => {
    const updated = [...examQuestions]
    updated[index].starterCode = code
    setExamQuestions(updated)
  }

  const handleDeleteQuestion = (index) => {
    setExamQuestions(examQuestions.filter((_, i) => i !== index))
  }

  const handleSendConfiguredExam = async () => {
    if (examQuestions.length === 0) {
      toast.error("Please generate or add at least 1 question to the exam first.")
      return
    }

    try {
      setActionLoading(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/send-configured-exam`,
        {
          resumeIds: [resume._id],
          questions: examQuestions,
          durationMinutes: examConfig.durationMinutes,
          linkExpiryHours: examConfig.linkExpiryHours,
          candidateEmailOverrides: { [resume._id]: candidateEmail }
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.success(res.data.message || "Configured assessment link emailed!")
      setActiveModal(null)
      setResume((prev) => ({ ...prev, isShortlisted: true, examStatus: "invited", hiringStatus: "exam_invited" }))
      fetchExamData()
    } catch (err) {
      toast.error("Error sending configured exam: " + (err.response?.data?.message || err.message))
    } finally {
      setActionLoading(false)
    }
  }

  // Stage 3: Technical Round 1 Passed & Interview Schedule
  const handleSendRound1Passed = async () => {
    try {
      setActionLoading(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/send-round1-passed`,
        {
          resumeIds: [resume._id],
          scheduledDate: round1Form.scheduledDate,
          scheduledTime: round1Form.scheduledTime,
          customMeetUrl: round1Form.customMeetUrl
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.success(res.data.message || "Round 1 passed email sent!")
      setActiveModal(null)
      setResume((prev) => ({ ...prev, hiringStatus: "interview_scheduled" }))
      fetchExamData()
    } catch (err) {
      toast.error("Error sending Round 1 passed email: " + (err.response?.data?.message || err.message))
    } finally {
      setActionLoading(false)
    }
  }

  // Stage 4: Direct Video Interview Link
  const handleSendVideoInterviewInvite = async () => {
    try {
      setActionLoading(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/interview-invite/${resume._id}`,
        {
          candidateEmail,
          customMeetUrl: interviewForm.customMeetUrl,
          scheduledDate: interviewForm.scheduledDate,
          scheduledTime: interviewForm.scheduledTime
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.success(res.data.message || "Video interview invite sent!")
      setActiveModal(null)
      setResume((prev) => ({ ...prev, hiringStatus: "interview_scheduled" }))
      fetchExamData()
    } catch (err) {
      toast.error("Error sending video interview invite: " + (err.response?.data?.message || err.message))
    } finally {
      setActionLoading(false)
    }
  }

  // Stage 5: Final Offer Letter
  const handleSendOfferLetter = async () => {
    try {
      setActionLoading(true)
      const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token")
      const backendUrl = getBackendUrl()

      const res = await axios.post(
        `${backendUrl}/api/exams/send-offer-letter`,
        {
          resumeIds: [resume._id],
          roleCategory: offerForm.roleCategory,
          ctc: offerForm.ctc,
          joiningDate: offerForm.joiningDate,
          hrMessage: offerForm.hrMessage
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.success(res.data.message || "Offer letter sent successfully!")
      setActiveModal(null)
      setResume((prev) => ({ ...prev, hiringStatus: "hired" }))
    } catch (err) {
      toast.error("Error sending offer letter email: " + (err.response?.data?.message || err.message))
    } finally {
      setActionLoading(false)
    }
  }

  const handleDownloadOfferPdf = () => {
    const backendUrl = getBackendUrl()
    const query = new URLSearchParams({
      roleCategory: offerForm.roleCategory || resume?.roleCategory || "",
      ctc: offerForm.ctc || "",
      joiningDate: offerForm.joiningDate || "",
      hrMessage: offerForm.hrMessage || ""
    }).toString()

    window.open(`${backendUrl}/api/exams/download-offer-letter/${resume._id}?${query}`, "_blank")
  }

  if (loadingCandidate) {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-[#0F1012] flex flex-col items-center justify-center p-6 text-center text-[#F9F8F6]">
        <div className="w-10 h-10 border-2 border-violet-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-zinc-400 text-xs">Loading Candidate Dossier & Resume Document...</p>
      </div>
    )
  }

  if (!resume) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#0F1012] flex flex-col items-center justify-center p-6 text-center text-[#F9F8F6]">
        <div className="w-16 h-16 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/20 flex items-center justify-center mb-4">
          <FileText className="w-8 h-8" />
        </div>
        <h2 className="font-serif text-3xl text-white mb-2">No Candidate Dossier Selected</h2>
        <p className="text-zinc-400 text-xs sm:text-sm max-w-md mb-6 font-sans">
          Please search and select a candidate from the Candidate Pool to inspect details.
        </p>
        <button
          onClick={() => navigate("/")}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FAF8F5] !text-[#0F1012] font-bold text-xs shadow-xl hover:bg-white transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Candidate Search</span>
        </button>
      </div>
    )
  }

  const backendBase = getBackendUrl()
  const token = localStorage.getItem("token") || localStorage.getItem("talent_ai_token") || ""
  const pdfUrl = resume?._id
    ? `${backendBase}/resumes/${resume._id}/file?token=${encodeURIComponent(token)}`
    : null

  const onDocumentLoadSuccess = ({ numPages }) => {
    setNumPages(numPages)
    setPdfError(false)
  }

  const onDocumentLoadError = (err) => {
    console.error("PDF Load Error:", err)
    setPdfError(true)
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#0F1012] text-[#F9F8F6] p-4 sm:p-6 lg:p-10 font-sans overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* TOP NAVIGATION BAR */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-[#23252E] pb-4"
        >
          <button
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-300 hover:text-white px-4 py-2 rounded-full bg-[#16171B] border border-[#272930] hover:border-zinc-500 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-violet-400" />
            <span>Back to Candidate List</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleDownloadPdfReport}
              disabled={exportingPdf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all cursor-pointer shadow-lg"
              title="Download Full Candidate Evaluation Report PDF"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>{exportingPdf ? "Exporting PDF..." : "Download PDF Dossier"}</span>
            </button>

            <a
              href={`https://meet.jit.si/TalentAI-Interview-${resume._id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition-all cursor-pointer shadow-lg"
              title="HR Direct Join Live Jitsi Interview Room"
            >
              <Video className="w-4 h-4 text-cyan-400" />
              <span>Join Jitsi Interview</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>

            <button
              onClick={handleDeleteResume}
              disabled={deletingResume}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingResume ? "Deleting..." : "Delete Candidate CV"}</span>
            </button>

            {pdfUrl && !pdfError && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 border border-violet-500/30 text-xs font-semibold transition-all cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Raw Document</span>
              </a>
            )}
          </div>
        </motion.div>

        {/* MAIN DOSSIER GRID FOR PRINT/PDF CAPTURE */}
        <div ref={reportRef} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start bg-[#0F1012] p-2 rounded-3xl">

          {/* FULL-WIDTH HIRING PIPELINE & ACTION BOXES */}
          {(() => {
            const stages = [
              { key: "shortlisted", label: "Shortlisted" },
              { key: "exam_invited", label: "Exam" },
              { key: "exam_completed", label: "Evaluated" },
              { key: "interview_scheduled", label: "Interview" },
              { key: "hired", label: "Hired" }
            ]
            const currentIdx = stages.findIndex((s) => s.key === resume.hiringStatus)
            const progressPercent = currentIdx <= 0 ? 0 : Math.round((currentIdx / (stages.length - 1)) * 100)

            const actionBoxes = [
              {
                id: "shortlist",
                title: "Shortlist Notice",
                subtitle: "Send shortlist email",
                icon: UserCheck,
                classes:
                  "bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 hover:border-emerald-400/60 text-emerald-300 hover:shadow-[0_8px_24px_rgba(16,185,129,0.25)]",
                iconColor: "text-emerald-400"
              },
              {
                id: "exam_config",
                title: "AI Exam",
                subtitle: "Configure & invite",
                icon: Sliders,
                classes:
                  "bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/30 hover:border-blue-400/60 text-blue-300 hover:shadow-[0_8px_24px_rgba(59,130,246,0.25)]",
                iconColor: "text-blue-400"
              },
              {
                id: "round1_passed",
                title: "Pass Round 1",
                subtitle: "Jitsi schedule mail",
                icon: FileCheck,
                classes:
                  "bg-violet-500/10 hover:bg-violet-500/20 border-violet-500/30 hover:border-violet-400/60 text-violet-300 hover:shadow-[0_8px_24px_rgba(139,92,246,0.28)]",
                iconColor: "text-violet-400"
              },
              {
                id: "interview",
                title: "Video Interview",
                subtitle: "Send direct room link",
                icon: Video,
                classes:
                  "bg-purple-500/10 hover:bg-purple-500/20 border-purple-500/30 hover:border-purple-400/60 text-purple-300 hover:shadow-[0_8px_24px_rgba(168,85,247,0.28)]",
                iconColor: "text-purple-400"
              },
              {
                id: "offer",
                title: "Offer Letter",
                subtitle: "Send official PDF offer",
                icon: Award,
                classes:
                  "bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 hover:border-amber-400/60 text-amber-300 hover:shadow-[0_8px_24px_rgba(245,158,11,0.25)]",
                iconColor: "text-amber-400"
              }
            ]

            return (
              <div className="lg:col-span-12 bg-[#16171B] border border-[#272930] rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase text-violet-400 font-semibold">
                    <Sparkles className="w-4 h-4" />
                    <span>// Hiring Pipeline & Stage Actions</span>
                  </div>
                  <span className="text-zinc-300 text-[11px] font-mono uppercase px-3 py-1 rounded-full bg-white/5 border border-white/10">
                    Stage: {resume.hiringStatus ? resume.hiringStatus.replace(/_/g, " ") : "indexed"}
                  </span>
                </div>

                {/* Full-Width Progress Stepper */}
                <div className="relative bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-2xl p-4">
                  <div className="relative flex items-center justify-between">
                    <div className="absolute left-5 right-5 top-3.5 h-0.5 bg-zinc-800 rounded-full z-0" />
                    <div
                      className="absolute left-5 top-3.5 h-0.5 bg-gradient-to-r from-emerald-500 via-violet-500 to-indigo-400 rounded-full z-0 transition-all duration-500"
                      style={{ width: `calc(${progressPercent}% - ${progressPercent > 0 ? "2.5rem" : "0px"})` }}
                    />
                    {stages.map((stage, idx) => {
                      const isDone = currentIdx >= idx
                      const isCurrent = currentIdx === idx
                      return (
                        <div key={stage.key} className="relative z-10 flex flex-col items-center text-center flex-1">
                          <div
                            className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center border transition-all duration-300 ${
                              isCurrent
                                ? "bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 border-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.5)] scale-110"
                                : isDone
                                ? "bg-emerald-500/90 text-slate-950 border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                                : "bg-[#121318] text-zinc-500 border-zinc-700"
                            }`}
                          >
                            {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          <span
                            className={`text-[11px] mt-1.5 font-medium transition-colors duration-300 ${
                              isCurrent ? "text-emerald-300 font-semibold" : isDone ? "text-zinc-300" : "text-zinc-500"
                            }`}
                          >
                            {stage.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* 5-Column Horizontal Action Box Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {actionBoxes.map((box) => {
                    const Icon = box.icon
                    return (
                      <button
                        key={box.id}
                        onClick={() => handleOpenStageModal(box.id)}
                        className={`group p-4 rounded-2xl border text-left transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between gap-3 cursor-pointer ${box.classes}`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div className="p-2 rounded-xl bg-white/5 border border-white/10 group-hover:scale-110 transition-transform duration-300">
                            <Icon className={`w-4 h-4 ${box.iconColor}`} />
                          </div>
                          <Send className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-300" />
                        </div>
                        <div>
                          <div className="text-xs font-bold tracking-tight">{box.title}</div>
                          <div className="text-[11px] opacity-75">{box.subtitle}</div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {/* LEFT COLUMN: STICKY CANDIDATE SUMMARY */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 space-y-6 lg:sticky lg:top-24 self-start"
          >
            {/* DOSSIER CARD */}
            <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center space-x-4">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-indigo-700 text-white font-serif font-bold text-2xl flex items-center justify-center shadow-lg border border-white/10 shrink-0">
                    {resume.name ? resume.name.charAt(0).toUpperCase() : "C"}
                  </div>
                  <div>
                    <h1 className="font-serif text-2xl sm:text-3xl font-normal text-white leading-tight">
                      {resume.name || "Candidate Dossier"}
                    </h1>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-1">
                      <GraduationCap className="w-4 h-4 text-violet-400 shrink-0" />
                      <span className="truncate">{resume.college || "Academic Graduate"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <div className="px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-xs font-bold">
                    {resume.score ? `${resume.score} Match` : "Verified"}
                  </div>
                </div>
              </div>

              {/* CANDIDATE EMAIL FIELD */}
              <div className="bg-[#0F1012] border border-[#272930] rounded-2xl p-3.5 space-y-2">
                <label className="block text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                  Registered Candidate Email Address
                </label>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-violet-400 shrink-0" />
                  <input
                    type="email"
                    placeholder="candidate@example.com"
                    value={candidateEmail}
                    onChange={(e) => setCandidateEmail(e.target.value)}
                    className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* TECHNICAL ASSESSMENT STATUS & EXAM SCORE CARD */}
              <div className="bg-[#0F1012] border border-[#272930] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-mono font-semibold uppercase text-zinc-300">Technical Assessment Status</span>
                  </div>
                  
                  {/* Exam Status Badge */}
                  {resume.examStatus === "completed" ? (
                    <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full font-mono text-[10px] font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      <span>COMPLETED</span>
                    </span>
                  ) : resume.examStatus === "in_progress" ? (
                    <span className="px-3 py-1 bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-full font-mono text-[10px] font-bold flex items-center gap-1 animate-pulse">
                      <Clock className="w-3 h-3 text-cyan-400" />
                      <span>IN PROGRESS</span>
                    </span>
                  ) : resume.examStatus === "invited" ? (
                    <span className="px-3 py-1 bg-violet-500/20 text-violet-300 border border-violet-500/30 rounded-full font-mono text-[10px] font-bold flex items-center gap-1">
                      <Mail className="w-3 h-3 text-violet-400" />
                      <span>EXAM INVITED</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-zinc-800 text-zinc-400 border border-zinc-700 rounded-full font-mono text-[10px] font-bold">
                      NOT INVITED YET
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#272930]">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-mono text-zinc-400 uppercase">Exam Score:</span>
                    <div className="text-xl font-bold font-mono text-emerald-400">
                      {resume.examScore !== null && resume.examScore !== undefined ? (
                        `${resume.examScore}%`
                      ) : (
                        <span className="text-zinc-500 text-xs font-normal">Pending Evaluation</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-0.5 text-right">
                    <span className="text-[10px] font-mono text-zinc-400 uppercase">Hiring Pipeline Stage:</span>
                    <div className="text-xs font-semibold text-violet-300 capitalize">
                      {resume.hiringStatus ? resume.hiringStatus.replace(/_/g, " ") : (resume.isShortlisted ? "Shortlisted" : "Indexed")}
                    </div>
                  </div>
                </div>

                {/* AI Evaluation Notes if available */}
                {examData?.aiFeedback && (
                  <div className="bg-[#16171B] border border-[#272930] rounded-xl p-3 text-[11px] text-zinc-300 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-emerald-400 font-semibold block">
                      AI Evaluation Summary:
                    </span>
                    <p className="leading-relaxed text-zinc-300 italic">
                      "{examData.aiFeedback}"
                    </p>
                  </div>
                )}

                {/* PROCTORING INTEGRITY AUDIT CARD */}
                {examData && (
                  <div className="bg-[#141519] border border-amber-500/30 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-mono font-bold uppercase text-amber-300">Anti-Cheat Proctoring Audit</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${ (examData.integrityScore ?? 100) >= 90 ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : (examData.integrityScore ?? 100) >= 70 ? "bg-amber-500/10 text-amber-400 border-amber-500/30" : "bg-rose-500/10 text-rose-400 border-rose-500/30"}`}>
                        Trust Score: {examData.integrityScore ?? 100}%
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono">
                      <div className="bg-[#1A1B20] border border-[#272930] p-1.5 rounded-lg">
                        <span className="text-zinc-400 block">Tab Switches</span>
                        <span className={`font-bold text-xs ${(examData.tabSwitchCount || 0) > 0 ? "text-rose-400" : "text-emerald-400"}`}>{examData.tabSwitchCount || 0}</span>
                      </div>
                      <div className="bg-[#1A1B20] border border-[#272930] p-1.5 rounded-lg">
                        <span className="text-zinc-400 block">Paste Attempts</span>
                        <span className={`font-bold text-xs ${(examData.pasteCount || 0) > 0 ? "text-amber-400" : "text-emerald-400"}`}>{examData.pasteCount || 0}</span>
                      </div>
                      <div className="bg-[#1A1B20] border border-[#272930] p-1.5 rounded-lg">
                        <span className="text-zinc-400 block">Fullscreen Exits</span>
                        <span className={`font-bold text-xs ${(examData.fullscreenExitCount || 0) > 0 ? "text-rose-400" : "text-emerald-400"}`}>{examData.fullscreenExitCount || 0}</span>
                      </div>
                    </div>

                    {examData.proctoringLogs && examData.proctoringLogs.length > 0 ? (
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-400 font-semibold block">Violation Log Timeline:</span>
                        {examData.proctoringLogs.map((log, i) => (
                          <div key={i} className="flex items-start justify-between bg-[#1A1B20] border border-[#272930] p-1.5 rounded text-[10px] text-zinc-300 gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0"></span>
                              <span className="font-semibold text-rose-300">{log.eventType}</span>
                              <span className="text-zinc-400 text-[9px] truncate max-w-[140px]">{log.details}</span>
                            </div>
                            <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                              {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10px] font-mono text-emerald-400/80 bg-emerald-950/20 border border-emerald-500/20 rounded p-1.5 text-center">
                        ✓ Clean Session — No anti-cheating violations detected during assessment.
                      </div>
                    )}
                  </div>
                )}

                {/* AI CODE COMPLEXITY & QUALITY ANALYSIS CARD */}
                {examData?.codeSubmissions && examData.codeSubmissions.length > 0 && (
                  <div className="bg-[#141519] border border-indigo-500/30 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-indigo-400" />
                        <span className="text-xs font-mono font-bold uppercase text-indigo-300">AI Code Quality & Complexity Analysis</span>
                      </div>
                      <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                        {examData.codeSubmissions.length} Solution(s)
                      </span>
                    </div>

                    <div className="space-y-3">
                      {examData.codeSubmissions.map((sub, idx) => (
                        <div key={idx} className="bg-[#1A1B20] border border-[#272930] rounded-lg p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-indigo-300 font-bold text-[11px]">
                              Solution #{idx + 1} ({sub.language || "javascript"})
                            </span>
                            <div className="flex items-center gap-2 font-mono text-[10px]">
                              <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-bold">
                                {sub.timeComplexity || "O(N)"}
                              </span>
                              <span className="bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded font-bold">
                                {sub.spaceComplexity || "O(1)"}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                            <div className="bg-[#141519] p-1.5 rounded border border-[#272930] flex justify-between">
                              <span className="text-zinc-400">Quality Score:</span>
                              <span className="font-bold text-emerald-400">{sub.codeQualityScore || 85}/100</span>
                            </div>
                            <div className="bg-[#141519] p-1.5 rounded border border-[#272930] flex justify-between">
                              <span className="text-zinc-400">AI Copy Risk:</span>
                              <span className={`font-bold ${sub.plagiarismFlag ? "text-rose-400" : "text-emerald-400"}`}>
                                {sub.plagiarismFlag ? `High Risk (${sub.plagiarismConfidence}%)` : "Low / Organic"}
                              </span>
                            </div>
                          </div>

                          {sub.aiAnalysis && (
                            <p className="text-[10px] text-zinc-300 leading-normal italic bg-[#141519]/60 p-2 rounded border border-[#272930]">
                              "{sub.aiAnalysis}"
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* WEBCAM AI PROCTOR SNAPSHOTS GALLERY CARD */}
                {examData?.proctoringSnapshots && examData.proctoringSnapshots.length > 0 && (
                  <div className="bg-[#141519] border border-cyan-500/30 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Camera className="w-4 h-4 text-cyan-400" />
                        <span className="text-xs font-mono font-bold uppercase text-cyan-300">Webcam AI Proctor Snapshots</span>
                      </div>
                      <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                        {examData.proctoringSnapshots.length} Captured
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {examData.proctoringSnapshots.map((snap, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedSnapshot(snap)}
                          className="bg-[#1A1B20] border border-[#272930] hover:border-cyan-500/50 rounded-lg p-1 space-y-1 cursor-pointer transition-all group overflow-hidden"
                        >
                          <div className="aspect-video bg-black rounded overflow-hidden relative">
                            <img
                              src={snap.imageData}
                              alt={`Proctor Snapshot ${idx + 1}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-all"
                            />
                          </div>
                          <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400 px-0.5">
                            <span>#{idx + 1}</span>
                            <span>{new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* DIRECT HR JITSI INTERVIEW PORTAL */}
              <div className="bg-[#0F1012] border border-cyan-500/30 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-mono font-semibold uppercase text-cyan-300">Live Video Interview Room</span>
                  </div>
                  <span className="text-[10px] font-mono text-cyan-400/70 border border-cyan-500/20 px-2 py-0.5 rounded-full">Jitsi Meet</span>
                </div>
                
                <p className="text-[11px] text-zinc-400 leading-normal">
                  Directly join candidate <strong>{resume.name || "Candidate"}</strong>'s live video interview room without waiting for email dispatches.
                </p>

                <a
                  href={`https://meet.jit.si/TalentAI-Interview-${resume._id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg border border-cyan-400/30 mt-2"
                >
                  <Video className="w-4 h-4 text-white" />
                  <span>Join HR Jitsi Video Interview Room</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>

              {/* EDITORIAL AI INSIGHT */}
              {resume.reason && (
                <div className="bg-violet-950/20 border border-violet-800/40 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-violet-400 font-mono text-[10px] uppercase">
                    <Sparkles className="w-4 h-4" />
                    <span>Editorial AI Insight</span>
                  </div>
                  <p className="text-zinc-300 leading-relaxed font-sans">
                    {resume.reason}
                  </p>
                </div>
              )}

              {/* SKILLS TAGS */}
              <div className="space-y-3">
                <h3 className="text-xs font-mono font-semibold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-violet-400" />
                  <span>Extracted Skills ({resume.skills?.length || 0})</span>
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {resume.skills && resume.skills.length > 0 ? (
                    resume.skills.map((skill, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 rounded-full bg-[#0F1012] border border-[#272930] text-zinc-300 text-xs font-medium"
                      >
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-zinc-500 text-xs">No skills tag extracted.</span>
                  )}
                </div>
              </div>
            </div>

          </motion.div>

          {/* RIGHT COLUMN: PDF VIEWER / PARSED DATA + AI CANDIDATE INSIGHTS */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-4 sm:p-6 shadow-xl flex flex-col justify-start gap-4">
            
            {/* TAB SWITCHER: RESUME PDF vs PARSED DATA */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="inline-flex items-center gap-1.5 bg-[#0B0C10] p-1.5 rounded-2xl border border-white/10 shadow-inner">
                <button
                  onClick={() => setRightTab("pdf")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 cursor-pointer ${
                    rightTab === "pdf"
                      ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                      : "text-zinc-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Resume PDF</span>
                </button>
                <button
                  onClick={() => setRightTab("parsed")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 cursor-pointer ${
                    rightTab === "parsed"
                      ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                      : "text-zinc-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Parsed Data</span>
                </button>
              </div>
            </div>

            {rightTab === "parsed" ? (
              <div className="space-y-6 pt-2">
                {/* Skills Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-violet-400 font-semibold flex items-center gap-2">
                    <Award className="w-4 h-4" />
                    <span>Extracted Skills ({resume.skills?.length || 0})</span>
                  </h4>
                  <div className="flex flex-wrap gap-2.5">
                    {resume.skills && resume.skills.length > 0 ? (
                      resume.skills.map((skill, idx) => {
                        const colors = [
                          "bg-indigo-500/15 text-indigo-300 border-indigo-500/30 shadow-[0_0_10px_rgba(99,102,241,0.22)]",
                          "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.22)]",
                          "bg-cyan-500/15 text-cyan-300 border-cyan-500/30 shadow-[0_0_10px_rgba(6,182,212,0.22)]",
                          "bg-violet-500/15 text-violet-300 border-violet-500/30 shadow-[0_0_10px_rgba(139,92,246,0.22)]"
                        ]
                        return (
                          <span
                            key={idx}
                            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold hover:scale-105 transition-all duration-300 cursor-default ${colors[idx % colors.length]}`}
                          >
                            {skill}
                          </span>
                        )
                      })
                    ) : (
                      <span className="text-zinc-500 text-xs">No skills extracted.</span>
                    )}
                  </div>
                </div>

                {/* Projects Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-violet-400 font-semibold flex items-center gap-2">
                    <Code2 className="w-4 h-4" />
                    <span>Extracted Projects ({resume.projects?.length || 0})</span>
                  </h4>
                  {resume.projects && resume.projects.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3.5">
                      {resume.projects.map((proj, idx) => (
                        <div
                          key={idx}
                          className="group bg-white/5 backdrop-blur-md border border-white/10 hover:border-violet-500/40 rounded-2xl p-5 space-y-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(139,92,246,0.12)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-base font-bold bg-gradient-to-r from-white via-violet-200 to-indigo-300 bg-clip-text text-transparent">
                              {proj.title}
                            </h5>
                            <Sparkles className="w-3.5 h-3.5 text-violet-400/60 group-hover:text-violet-300 transition-colors duration-300 shrink-0" />
                          </div>
                          {proj.description && (
                            <p className="text-xs text-zinc-300/90 leading-relaxed">{proj.description}</p>
                          )}
                          {proj.techStack && proj.techStack.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {proj.techStack.map((tech, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="px-2.5 py-0.5 rounded-lg bg-violet-500/10 border border-violet-500/25 text-violet-300 text-[11px] font-medium shadow-[0_0_8px_rgba(139,92,246,0.15)]"
                                >
                                  {tech}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-8 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/25 text-violet-400 flex items-center justify-center mx-auto shadow-[0_0_15px_rgba(139,92,246,0.2)]">
                        <Code2 className="w-6 h-6" />
                      </div>
                      <h5 className="text-sm font-semibold text-white">No Structured Projects Found</h5>
                      <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                        This resume was either indexed before structured project extraction was enabled, or no dedicated project section was detected. Re-upload the resume to extract project cards with Gemini AI.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
            {/* VIEW CONTROLS & TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272930] pb-4 mb-0 text-xs text-zinc-400">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-violet-400" />
                <span className="font-serif italic font-normal text-white text-base truncate max-w-[200px]">
                  {pdfError ? "Parsed Resume Text & Summary" : "Resume Document Preview"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Page Navigation Controls (for Multi-Page Resumes) */}
                {viewMode === "canvas" && numPages && numPages > 1 && (
                  <div className="flex items-center gap-1 bg-[#0F1012] px-2 py-1 rounded-full border border-[#272930] text-[11px] text-zinc-300">
                    <button
                      disabled={pageNumber <= 1}
                      onClick={() => setPageNumber((prev) => Math.max(prev - 1, 1))}
                      className="p-1 rounded hover:bg-[#272930] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                      title="Previous Page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[10px] px-1">
                      {pageNumber} / {numPages}
                    </span>
                    <button
                      disabled={pageNumber >= numPages}
                      onClick={() => setPageNumber((prev) => Math.min(prev + 1, numPages))}
                      className="p-1 rounded hover:bg-[#272930] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                      title="Next Page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Zoom Controls */}
                {viewMode === "canvas" && pdfUrl && !pdfError && (
                  <div className="flex items-center gap-1 bg-[#0F1012] px-2 py-1 rounded-full border border-[#272930] text-[11px] text-zinc-300">
                    <button
                      onClick={() => setScale((s) => Math.max(s - 0.15, 0.5))}
                      className="p-1 rounded hover:bg-[#272930] cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[10px] w-10 text-center">
                      {Math.round(scale * 100)}%
                    </span>
                    <button
                      onClick={() => setScale((s) => Math.min(s + 0.15, 2.0))}
                      className="p-1 rounded hover:bg-[#272930] cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setScale(1.0)}
                      className="p-1 rounded hover:bg-[#272930] text-zinc-400 hover:text-white cursor-pointer ml-0.5"
                      title="Reset Zoom"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* View Mode Switcher */}
                <div className="flex items-center bg-[#0F1012] p-1 rounded-full border border-[#272930] text-[11px]">
                  <button
                    onClick={() => setViewMode("canvas")}
                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${viewMode === "canvas" ? "bg-violet-600 text-white font-semibold shadow-md" : "text-zinc-400 hover:text-white"}`}
                  >
                    Canvas View
                  </button>
                  <button
                    onClick={() => setViewMode("native")}
                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${viewMode === "native" ? "bg-violet-600 text-white font-semibold shadow-md" : "text-zinc-400 hover:text-white"}`}
                  >
                    Embedded
                  </button>
                  <button
                    onClick={() => setViewMode("text")}
                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${viewMode === "text" ? "bg-violet-600 text-white font-semibold shadow-md" : "text-zinc-400 hover:text-white"}`}
                  >
                    Parsed Text
                  </button>
                </div>
              </div>
            </div>

            {/* DOCUMENT / FALLBACK TEXT DISPLAY */}
            <div className="flex-1 flex justify-center items-start bg-[#0F1012] rounded-2xl border border-[#272930] p-4 sm:p-6 overflow-y-auto overflow-x-auto min-h-[600px] max-h-[800px] w-full">
              {viewMode === "text" || pdfError ? (
                /* PARSED RESUME TEXT FALLBACK VIEWER (handles 404 missing PDFs gracefully) */
                <div className="w-full space-y-6 text-left font-sans text-xs text-zinc-300">
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center gap-3">
                    <Sparkles className="w-5 h-5 shrink-0" />
                    <div>
                      <div className="font-bold text-sm">Parsed Candidate Resume Content</div>
                      <div className="text-[11px] text-amber-200 mt-0.5">
                        {pdfError
                          ? "Original PDF file binary is missing from backend disk storage (404). Viewing parsed candidate text below."
                          : "Displaying extracted raw resume text & AI synopsis."}
                      </div>
                    </div>
                  </div>

                  {/* AI SUMMARY BOX */}
                  {resume.summary && (
                    <div className="bg-[#16171B] border border-[#272930] rounded-2xl p-4 space-y-2">
                      <div className="flex items-center gap-2 text-violet-400 font-mono text-[10px] uppercase">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Gemini Professional Summary</span>
                      </div>
                      <p className="font-serif italic text-base text-white leading-relaxed">
                        "{resume.summary}"
                      </p>
                    </div>
                  )}

                  {/* RAW RESUME TEXT */}
                  <div className="space-y-2">
                    <div className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                      Extracted Full Resume Text Snippet:
                    </div>
                    <div className="bg-[#16171B] border border-[#272930] rounded-2xl p-4 font-mono text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap max-h-96 overflow-y-auto">
                      {resume.resumeText || "No plain text extracted from resume document."}
                    </div>
                  </div>
                </div>
              ) : pdfUrl ? (
                viewMode === "canvas" ? (
                  <div className="py-2 flex justify-center w-full">
                    <Document
                      file={pdfUrl}
                      onLoadSuccess={onDocumentLoadSuccess}
                      onLoadError={onDocumentLoadError}
                      loading={
                        <div className="text-xs text-zinc-400 py-16 flex flex-col items-center gap-3">
                          <div className="w-7 h-7 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"></div>
                          Rendering Resume Document...
                        </div>
                      }
                    >
                      <Page
                        pageNumber={pageNumber}
                        scale={scale}
                        renderTextLayer={false}
                        renderAnnotationLayer={false}
                        className="shadow-2xl rounded-lg overflow-hidden border border-[#272930]"
                      />
                    </Document>
                  </div>
                ) : (
                  <iframe
                    src={pdfUrl}
                    title="Resume PDF Embedded Preview"
                    className="w-full h-[700px] rounded-xl border border-[#272930]"
                  />
                )
              ) : (
                <div className="text-center p-8 text-zinc-500 text-xs flex flex-col items-center gap-2 font-sans">
                  <FileText className="w-8 h-8 opacity-40" />
                  PDF file path missing. Switching to parsed text view above.
                </div>
              )}
            </div>
              </>
            )}
            </div>

            {/* AI CANDIDATE INSIGHTS / INTERVIEW SCORECARD PANEL */}
            <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-violet-400 font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>// AI Candidate Insights & Scorecard</span>
                </div>
                <span className="text-[11px] font-mono text-zinc-400 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10">
                  {resume.roleCategory || "Software Engineering"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Exam Integrity Score Card */}
                <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-zinc-400">Exam Integrity Score</span>
                    <ShieldAlert className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-2xl font-extrabold font-mono ${
                      (examData?.integrityScore ?? 100) >= 85
                        ? "text-emerald-400"
                        : (examData?.integrityScore ?? 100) >= 60
                        ? "text-amber-400"
                        : "text-rose-400"
                    }`}>
                      {examData?.integrityScore ?? 100}%
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {examData ? "Proctored Session" : "No Exam Taken Yet"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-zinc-400 pt-1 border-t border-white/10">
                    <span>Tab Switches: <strong className="text-zinc-200">{examData?.tabSwitchCount ?? 0}</strong></span>
                    <span>•</span>
                    <span>Webcam Flags: <strong className="text-zinc-200">{examData?.webcamViolationCount ?? 0}</strong></span>
                  </div>
                </div>

                {/* Top Skills Match Card */}
                <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-zinc-400">Top Skills Match</span>
                    <Award className="w-4 h-4 text-violet-400" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {resume.skills && resume.skills.length > 0 ? (
                      resume.skills.slice(0, 6).map((skill, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-200 text-[11px] font-medium"
                        >
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">No skills indexed yet.</span>
                    )}
                  </div>
                </div>
              </div>

              {/* AI Summary Card */}
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-indigo-300">
                  <FileText className="w-3.5 h-3.5" />
                  <span>AI Summary & Evaluation</span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {examData?.aiFeedback || resume.summary || resume.reason || "AI summary will appear once the candidate profile or assessment is evaluated."}
                </p>
              </div>
            </div>

          </motion.div>

        </div>

      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: SHORTLIST & ASSESSMENT DATE NOTICE */}
      {/* ========================================================================= */}
      {activeModal === "shortlist" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1012]/80 backdrop-blur-md">
          <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl relative space-y-6">
            <div className="flex items-center justify-between border-b border-[#272930] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl text-white">Shortlist & Assessment Date Email</h3>
                  <p className="text-xs text-zinc-400">Sending to {resume.name}</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs font-sans">
              <div className="p-3.5 rounded-2xl bg-[#0F1012] border border-[#272930] text-zinc-300 leading-relaxed">
                <strong>Mail Subject:</strong> ✨ Good News! Your Resume Has Been Shortlisted - Online Assessment Schedule
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Assessment Date *</label>
                  <input
                    type="date"
                    value={shortlistForm.scheduledDate}
                    onChange={(e) => setShortlistForm({ ...shortlistForm, scheduledDate: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Assessment Time *</label>
                  <input
                    type="time"
                    value={shortlistForm.scheduledTime}
                    onChange={(e) => setShortlistForm({ ...shortlistForm, scheduledTime: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">HR Custom Message / Instructions</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Please be ready with a stable internet connection and webcam..."
                  value={shortlistForm.customNotes}
                  onChange={(e) => setShortlistForm({ ...shortlistForm, customNotes: e.target.value })}
                  className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-full text-xs text-zinc-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSendShortlistNotice}
                disabled={actionLoading || !shortlistForm.scheduledDate}
                className="px-6 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                <span>{actionLoading ? "Sending..." : "Send Shortlist Email"}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: CUSTOM & AI EXAM CONFIGURATOR & EDITABLE QUESTIONS EDITOR */}
      {/* ========================================================================= */}
      {activeModal === "exam_config" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1012]/80 backdrop-blur-md">
          <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl relative space-y-6">
            
            <div className="flex items-center justify-between border-b border-[#272930] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/20">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl text-white">Custom Exam Generator & Live Question Editor</h3>
                  <p className="text-xs text-zinc-400">Configure duration, MCQ/Coding counts, AI generation & manual edits</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Parameters */}
            <div className="bg-[#0F1012] border border-[#272930] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs font-sans">
              <div>
                <label className="block text-zinc-400 font-mono uppercase text-[10px] mb-1">Duration (Min)</label>
                <select
                  value={examConfig.durationMinutes}
                  onChange={(e) => setExamConfig({ ...examConfig, durationMinutes: Number(e.target.value) })}
                  className="w-full bg-[#16171B] border border-[#272930] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                >
                  <option value={10}>10 Minutes</option>
                  <option value={15}>15 Minutes</option>
                  <option value={30}>30 Minutes</option>
                  <option value={45}>45 Minutes</option>
                  <option value={60}>60 Minutes</option>
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 font-mono uppercase text-[10px] mb-1">MCQ Count</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={examConfig.mcqCount}
                  onChange={(e) => setExamConfig({ ...examConfig, mcqCount: Number(e.target.value) })}
                  className="w-full bg-[#16171B] border border-[#272930] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-zinc-400 font-mono uppercase text-[10px] mb-1">Coding Count</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={examConfig.codingCount}
                  onChange={(e) => setExamConfig({ ...examConfig, codingCount: Number(e.target.value) })}
                  className="w-full bg-[#16171B] border border-[#272930] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-zinc-400 font-mono uppercase text-[10px] mb-1">Link Expiry (Hours)</label>
                <select
                  value={examConfig.linkExpiryHours}
                  onChange={(e) => setExamConfig({ ...examConfig, linkExpiryHours: Number(e.target.value) })}
                  className="w-full bg-[#16171B] border border-[#272930] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                >
                  <option value={24}>24 Hours</option>
                  <option value={48}>48 Hours</option>
                  <option value={72}>72 Hours</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  onClick={() => handleGenerateAiQuestions()}
                  disabled={generatingAiQuestions}
                  className="w-full py-2 bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-md"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{generatingAiQuestions ? "Generating..." : "Generate AI"}</span>
                </button>
              </div>
            </div>

            {/* Questions Toolbar */}
            <div className="flex items-center justify-between border-b border-[#272930] pb-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-serif font-normal text-white text-base">Questions List ({examQuestions.length})</span>
                <span className="text-zinc-400 text-[11px] font-mono">HR Editable</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleAddCustomMcq}
                  className="px-3 py-1.5 bg-[#0F1012] hover:bg-zinc-800 text-violet-300 border border-violet-500/30 rounded-full font-medium transition cursor-pointer flex items-center gap-1 text-[11px]"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Custom MCQ</span>
                </button>

                <button
                  onClick={handleAddCustomCoding}
                  className="px-3 py-1.5 bg-[#0F1012] hover:bg-zinc-800 text-cyan-300 border border-cyan-500/30 rounded-full font-medium transition cursor-pointer flex items-center gap-1 text-[11px]"
                >
                  <Code2 className="w-3 h-3" />
                  <span>Add Coding Challenge</span>
                </button>
              </div>
            </div>

            {/* Questions Editor List */}
            <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
              {examQuestions.map((q, qIdx) => (
                <div key={q.id || qIdx} className="bg-[#0F1012] border border-[#272930] rounded-2xl p-4 space-y-3 relative font-sans text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-violet-600/20 text-violet-300 font-mono font-bold flex items-center justify-center">
                        Q{qIdx + 1}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${q.type === 'coding' ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20' : 'bg-violet-500/10 text-violet-300 border border-violet-500/20'}`}>
                        {q.type === 'coding' ? 'Coding Challenge' : 'Multiple Choice (MCQ)'}
                      </span>
                    </div>

                    <button
                      onClick={() => handleDeleteQuestion(qIdx)}
                      className="text-zinc-500 hover:text-rose-400 p-1 transition"
                      title="Delete Question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono text-zinc-400 uppercase mb-1">Question Prompt</label>
                    <textarea
                      rows={2}
                      value={q.questionText}
                      onChange={(e) => handleUpdateQuestionText(qIdx, e.target.value)}
                      className="w-full bg-[#16171B] border border-[#272930] rounded-xl p-2.5 text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  {q.type === "mcq" && (
                    <div className="space-y-2 pt-1">
                      <label className="block text-[10px] font-mono text-zinc-400 uppercase">Options (Select radio for correct answer)</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options?.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2 bg-[#16171B] border border-[#272930] rounded-xl px-2.5 py-1.5">
                            <input
                              type="radio"
                              name={`correct_${qIdx}`}
                              checked={q.correctOptionIndex === optIdx}
                              onChange={() => handleUpdateCorrectOption(qIdx, optIdx)}
                              className="accent-violet-500 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => handleUpdateMcqOption(qIdx, optIdx, e.target.value)}
                              className="w-full bg-transparent text-xs text-white focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {q.type === "coding" && (
                    <div className="space-y-2 pt-1">
                      <label className="block text-[10px] font-mono text-zinc-400 uppercase">JavaScript Starter Code</label>
                      <textarea
                        rows={3}
                        value={q.starterCode}
                        onChange={(e) => handleUpdateCodingStarter(qIdx, e.target.value)}
                        className="w-full bg-[#16171B] border border-[#272930] rounded-xl p-2.5 font-mono text-xs text-emerald-400 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#272930]">
              <div className="text-xs text-zinc-400">
                Sending custom exam link to <strong>{resume.name}</strong>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-full text-xs text-zinc-400 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendConfiguredExam}
                  disabled={actionLoading || examQuestions.length === 0}
                  className="px-6 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  <span>{actionLoading ? "Sending Invites..." : "Send Configured Exam"}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: TECHNICAL ROUND 1 PASSED & JITSI INTERVIEW SCHEDULE */}
      {/* ========================================================================= */}
      {activeModal === "round1_passed" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1012]/80 backdrop-blur-md">
          <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 w-full max-w-xl shadow-2xl relative space-y-6">
            <div className="flex items-center justify-between border-b border-[#272930] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl text-white">Pass Technical Round 1 & Schedule Interview</h3>
                  <p className="text-xs text-zinc-400">Sends Round 1 clearance notice & Jitsi Meet join link</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#0F1012] border border-[#272930] rounded-2xl p-4 text-xs font-sans space-y-1">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Candidate Assessment Result:</div>
              <div className="flex items-center justify-between text-zinc-200">
                <span className="font-bold">{resume.name} ({candidateEmail})</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {resume.examScore !== null && resume.examScore !== undefined ? `${resume.examScore}% Score` : "Score Pending"}
                </span>
              </div>
            </div>

            <div className="space-y-4 text-xs font-sans">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Interview Date *</label>
                  <input
                    type="date"
                    value={round1Form.scheduledDate}
                    onChange={(e) => setRound1Form({ ...round1Form, scheduledDate: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Interview Time *</label>
                  <input
                    type="time"
                    value={round1Form.scheduledTime}
                    onChange={(e) => setRound1Form({ ...round1Form, scheduledTime: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Jitsi Meet Video Link (Optional override)</label>
                <input
                  type="text"
                  placeholder="https://meet.jit.si/TalentAI-Interview-Room (Auto-generated if empty)"
                  value={round1Form.customMeetUrl}
                  onChange={(e) => setRound1Form({ ...round1Form, customMeetUrl: e.target.value })}
                  className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-full text-xs text-zinc-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSendRound1Passed}
                disabled={actionLoading || !round1Form.scheduledDate}
                className="px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                <span>{actionLoading ? "Sending..." : "Send Round 1 Passed Email"}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: DIRECT ONLINE VIDEO INTERVIEW LINK */}
      {/* ========================================================================= */}
      {activeModal === "interview" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1012]/80 backdrop-blur-md">
          <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl relative space-y-6">
            <div className="flex items-center justify-between border-b border-[#272930] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl text-white">Direct Video Interview Link Email</h3>
                  <p className="text-xs text-zinc-400">Sending to {resume.name}</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs font-sans">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Scheduled Date *</label>
                  <input
                    type="date"
                    value={interviewForm.scheduledDate}
                    onChange={(e) => setInterviewForm({ ...interviewForm, scheduledDate: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Scheduled Time *</label>
                  <input
                    type="time"
                    value={interviewForm.scheduledTime}
                    onChange={(e) => setInterviewForm({ ...interviewForm, scheduledTime: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Jitsi Meet URL (Optional custom room)</label>
                <input
                  type="text"
                  placeholder="https://meet.jit.si/TalentAI-Interview (Auto-generated if left empty)"
                  value={interviewForm.customMeetUrl}
                  onChange={(e) => setInterviewForm({ ...interviewForm, customMeetUrl: e.target.value })}
                  className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-full text-xs text-zinc-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSendVideoInterviewInvite}
                disabled={actionLoading || !interviewForm.scheduledDate}
                className="px-6 py-2.5 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                <span>{actionLoading ? "Sending..." : "Send Video Join Link"}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: FINAL OFFER LETTER EMAIL */}
      {/* ========================================================================= */}
      {activeModal === "offer" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1012]/80 backdrop-blur-md">
          <div className="bg-[#16171B] border border-[#272930] rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl relative space-y-6">
            <div className="flex items-center justify-between border-b border-[#272930] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl text-white">Send Official Offer Letter Email</h3>
                  <p className="text-xs text-zinc-400">Sending to {resume.name}</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="text-zinc-400 hover:text-white transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs font-sans">
              <div>
                <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Designation / Role Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Senior Full Stack Engineer"
                  value={offerForm.roleCategory}
                  onChange={(e) => setOfferForm({ ...offerForm, roleCategory: e.target.value })}
                  className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Compensation / CTC *</label>
                  <input
                    type="text"
                    placeholder="e.g. 12 LPA or $110,000 / year"
                    value={offerForm.ctc}
                    onChange={(e) => setOfferForm({ ...offerForm, ctc: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">Joining Date *</label>
                  <input
                    type="date"
                    value={offerForm.joiningDate}
                    onChange={(e) => setOfferForm({ ...offerForm, joiningDate: e.target.value })}
                    className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-mono uppercase text-[10px] mb-1.5">HR Welcome Message</label>
                <textarea
                  rows={3}
                  placeholder="e.g. We were thoroughly impressed by your performance..."
                  value={offerForm.hrMessage}
                  onChange={(e) => setOfferForm({ ...offerForm, hrMessage: e.target.value })}
                  className="w-full bg-[#0F1012] border border-[#272930] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleDownloadOfferPdf}
                disabled={!offerForm.roleCategory}
                className="px-4 py-2 rounded-full bg-[#0F1012] hover:bg-zinc-800 text-amber-400 border border-amber-500/30 text-xs font-semibold transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                title="Preview and download the generated PDF Offer Letter"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Preview PDF</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-full text-xs text-zinc-400 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendOfferLetter}
                  disabled={actionLoading || !offerForm.roleCategory || !offerForm.joiningDate}
                  className="px-6 py-2.5 rounded-full bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  <span>{actionLoading ? "Sending..." : "Send PDF Offer Letter Email"}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WEBCAM PROCTOR SNAPSHOT MODAL */}
      {selectedSnapshot && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#141519] border border-cyan-500/40 rounded-2xl p-5 max-w-lg w-full space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-[#272930] pb-3">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-cyan-400" />
                <h3 className="text-sm font-mono font-bold text-white uppercase">Proctor Webcam Capture</h3>
              </div>
              <button
                onClick={() => setSelectedSnapshot(null)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-video bg-black rounded-xl overflow-hidden border border-[#272930] relative">
              <img
                src={selectedSnapshot.imageData}
                alt="Webcam Proctor Full Snapshot"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex items-center justify-between text-xs font-mono bg-[#1A1B20] p-3 rounded-xl border border-[#272930]">
              <div className="space-y-0.5">
                <span className="text-zinc-400 block text-[10px]">Reason:</span>
                <span className="text-cyan-300 font-semibold">{selectedSnapshot.flagReason || "Periodic AI Proctor Snapshot"}</span>
              </div>
              <div className="text-right space-y-0.5">
                <span className="text-zinc-400 block text-[10px]">Timestamp:</span>
                <span className="text-zinc-200 font-medium">{new Date(selectedSnapshot.timestamp).toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={executeDeleteResume}
        title="Delete Candidate Dossier?"
        description="Are you sure you want to permanently delete this candidate resume? This action will remove the record from your database and cannot be undone."
        confirmText="Delete Permanently"
        loading={deletingResume}
        variant="danger"
      />

    </div>
  )
}

export default CandidateDetails
