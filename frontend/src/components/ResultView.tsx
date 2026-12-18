import { Alert, Card, Col, Empty, List, Progress, Row, Tag, Typography } from 'antd'
import { WarningOutlined } from '@ant-design/icons'
import GreetingCard from './GreetingCard'
import type { AnalysisResult } from '../types'

/** 分数配色:≥80 绿 / ≥60 橙 / 其余红 */
export function scoreColor(score: number): string {
  if (score >= 80) return '#52c41a'
  if (score >= 60) return '#faad14'
  return '#ff4d4f'
}

export default function ResultView({ result }: { result: AnalysisResult }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 总分 + 一句话总评 */}
      <Card size="small">
        <Row gutter={16} align="middle">
          <Col flex="120px" style={{ textAlign: 'center' }}>
            <Progress
              type="circle"
              size={100}
              percent={result.total_score}
              strokeColor={scoreColor(result.total_score)}
              format={(p) => (
                <span>
                  <span style={{ fontSize: 26, fontWeight: 600 }}>{p ?? result.total_score}</span>
                  <br />
                  <span style={{ fontSize: 12, color: '#999' }}>匹配度</span>
                </span>
              )}
            />
          </Col>
          <Col flex="auto">
            <Typography.Paragraph style={{ marginBottom: 0, fontSize: 14 }}>
              {result.summary || '暂无总评'}
            </Typography.Paragraph>
          </Col>
        </Row>
      </Card>

      {/* 五个维度 */}
      {result.dimensions.length > 0 && (
        <Card size="small" title="分维度匹配分析">
          <List
            dataSource={result.dimensions}
            renderItem={(d) => (
              <List.Item>
                <div style={{ width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <Typography.Text strong>{d.name}</Typography.Text>
                    <Typography.Text style={{ color: scoreColor(d.score) }}>
                      {d.score} 分
                    </Typography.Text>
                  </div>
                  <Progress
                    percent={d.score}
                    strokeColor={scoreColor(d.score)}
                    showInfo={false}
                    style={{ marginBottom: 4 }}
                    size="small"
                  />
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {d.comment}
                  </Typography.Text>
                </div>
              </List.Item>
            )}
          />
        </Card>
      )}

      {/* 差距与风险 */}
      {(result.gaps.length > 0 || result.risks.length > 0) && (
        <Card size="small" title="差距与风险提示">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {result.risks.length > 0 && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                message="HR 可能一票否决的风险点"
                description={
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {result.risks.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                }
              />
            )}
            {result.gaps.length > 0 && (
              <div>
                <Typography.Text strong>差距与补强建议:</Typography.Text>
                <div style={{ marginTop: 4 }}>
                  {result.gaps.map((g, i) => (
                    <Tag key={i} style={{ marginBottom: 4, whiteSpace: 'normal', height: 'auto' }}>
                      {g}
                    </Tag>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* 招呼语 */}
      <Card size="small" title={`定制招呼语(${result.greetings.length} 版)`}>
        {result.greetings.length === 0 ? (
          <Empty description="未生成招呼语" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {result.greetings.map((g, i) => (
              <GreetingCard key={i} greeting={g} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
