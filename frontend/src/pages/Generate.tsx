import { useEffect, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Radio,
  Row,
  Select,
  Spin,
  Typography,
  Upload,
} from 'antd'
import { InboxOutlined, ThunderboltOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'
import { listResumes } from '../api/resumes'
import { createGeneration, extractJobFromImage } from '../api/generations'
import { errMsg } from '../api/client'
import ResultView from '../components/ResultView'
import type { AnalysisResult, ResumeListItem } from '../types'

const MIN_JOB_TEXT = 10

export default function Generate() {
  const { message } = AntdApp.useApp()
  const [resumes, setResumes] = useState<ResumeListItem[]>([])
  const [resumeId, setResumeId] = useState<number | null>(null)
  const [mode, setMode] = useState<'text' | 'image'>('text')
  const [jobTitle, setJobTitle] = useState('')
  const [jobText, setJobText] = useState('')
  const [jobSource, setJobSource] = useState<'text' | 'image'>('text')
  const [imageFile, setImageFile] = useState<UploadFile | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [extracted, setExtracted] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [result, setResult] = useState<AnalysisResult | null>(null)

  useEffect(() => {
    listResumes()
      .then((items) => setResumes(items))
      .catch((e) => message.error(errMsg(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const canGenerate =
    resumeId !== null && jobText.trim().length >= MIN_JOB_TEXT && !generating && !extracting

  const handlePickImage = async (file: UploadFile) => {
    const raw = file.originFileObj
    if (!raw) return false
    if (!['image/jpeg', 'image/png'].includes(raw.type)) {
      message.error('仅支持 JPG/JPEG 或 PNG 格式的截图')
      return false
    }
    if (raw.size > 5 * 1024 * 1024) {
      message.error('图片超过 5MB,请压缩后上传')
      return false
    }
    setImageFile(file)
    setExtracting(true)
    try {
      const text = await extractJobFromImage(raw)
      setJobText(text)
      setJobSource('image')
      setExtracted(true)
      message.success('识别完成,请在下方文本框确认或修正后生成')
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setExtracting(false)
    }
    return false // 阻止 antd 自动上传
  }

  const handleGenerate = async () => {
    if (resumeId === null) return
    setGenerating(true)
    setResult(null)
    try {
      const detail = await createGeneration({
        resume_id: resumeId,
        job_text: jobText.trim(),
        job_title: jobTitle.trim() || null,
        job_source: jobSource,
      })
      setResult(detail.result)
      message.success('生成完成,已自动保存到历史记录')
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <Row gutter={[16, 16]}>
      {/* 左侧:输入区 */}
      <Col xs={24} lg={10}>
        <Card title="第一步:填写职位信息" size="small">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <Typography.Text type="secondary">目标简历</Typography.Text>
              {resumes.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="还没有简历,请先上传"
                  style={{ margin: '8px 0' }}
                />
                // 空状态引导在下方按钮区处理
              ) : (
                <Select
                  style={{ width: '100%', marginTop: 4 }}
                  placeholder="选择用于匹配的简历"
                  value={resumeId}
                  onChange={setResumeId}
                  options={resumes.map((r) => ({
                    value: r.id,
                    label: `${r.name}(${r.char_count} 字,${r.file_type.toUpperCase()})`,
                  }))}
                />
              )}
            </div>

            <div>
              <Typography.Text type="secondary">职位名称(可选,便于历史检索)</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="如:前端开发工程师"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                maxLength={100}
              />
            </div>

            <div>
              <Radio.Group
                value={mode}
                onChange={(e) => setMode(e.target.value as 'text' | 'image')}
                optionType="button"
                buttonStyle="solid"
                options={[
                  { value: 'text', label: '粘贴职位描述' },
                  { value: 'image', label: '上传职位截图' },
                ]}
              />
            </div>

            {mode === 'image' && !extracted && (
              <Upload.Dragger
                accept="image/jpeg,image/png"
                maxCount={1}
                fileList={imageFile ? [imageFile] : []}
                beforeUpload={() => false}
                customRequest={() => undefined}
                onChange={({ fileList }) => {
                  const f = fileList[fileList.length - 1]
                  if (f && f !== imageFile && f.originFileObj) {
                    // 变更图片时重置旧的识别结果
                    setExtracted(false)
                    setJobText('')
                    handlePickImage(f)
                  }
                  if (fileList.length === 0) setImageFile(null)
                }}
                disabled={extracting}
              >
                {extracting ? (
                  <Spin tip="正在识别截图中的职位描述,约需 5~20 秒...">
                    <div style={{ padding: '24px 0' }} />
                  </Spin>
                ) : (
                  <>
                    <p className="ant-upload-drag-icon">
                      <InboxOutlined />
                    </p>
                    <p className="ant-upload-text">点击或拖拽职位截图到此处</p>
                    <p className="ant-upload-hint">JPG / PNG,≤ 5MB,AI 自动识别职位描述文字</p>
                  </>
                )}
              </Upload.Dragger>
            )}

            {mode === 'image' && extracted && (
              <Alert
                type="success"
                showIcon
                message="截图识别完成"
                description="已自动填入下方文本框,建议快速过一遍,修正识别错误后点击生成。"
                action={
                  <Button
                    size="small"
                    onClick={() => {
                      setExtracted(false)
                      setImageFile(null)
                      setJobText('')
                    }}
                  >
                    重新上传
                  </Button>
                }
              />
            )}

            <div>
              <Typography.Text type="secondary">职位描述(JD)</Typography.Text>
              <Input.TextArea
                style={{ marginTop: 4 }}
                rows={10}
                maxLength={8000}
                showCount
                placeholder={
                  mode === 'image'
                    ? '上传截图后自动填入,可手动修正'
                    : '粘贴完整的职位描述,包含岗位职责、任职要求等,信息越全匹配分析越准'
                }
                value={jobText}
                onChange={(e) => {
                  setJobText(e.target.value)
                  if (mode === 'text') setJobSource('text')
                }}
              />
            </div>

            <Button
              type="primary"
              size="large"
              icon={<ThunderboltOutlined />}
              disabled={!canGenerate}
              loading={generating}
              onClick={handleGenerate}
              block
            >
              {generating ? '生成中,约需 10~60 秒…' : '生成匹配分析与招呼语'}
            </Button>
            {resumeId === null && resumes.length === 0 && (
              <Typography.Text type="warning" style={{ fontSize: 12 }}>
                请先到「我的简历」上传一份 PDF 或 Word 简历
              </Typography.Text>
            )}
          </div>
        </Card>
      </Col>

      {/* 右侧:结果区 */}
      <Col xs={24} lg={14}>
        {generating ? (
          <Card style={{ textAlign: 'center', padding: 40 }}>
            <Spin size="large" tip="AI 正在对比简历与职位,分析匹配度并撰写招呼语…">
              <div style={{ padding: '80px 0' }} />
            </Spin>
          </Card>
        ) : result ? (
          <ResultView result={result} />
        ) : (
          <Card style={{ textAlign: 'center', padding: 40 }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="选择简历、填入职位描述后点击「生成」,结果会显示在这里"
              style={{ padding: '60px 0' }}
            />
          </Card>
        )}
      </Col>
    </Row>
  )
}
