# frozen_string_literal: true

require 'json'

# Visual & headless-browser tests for this TRMNL Third Party plugin.
# Run with: ./bin/trmnlp test --report report
# Docs: https://github.com/usetrmnl/trmnlp#third-party-plugins
RSpec.describe 'Devel TRMNL 3P' do
  MARKUP_URL = 'http://localhost:8787/markup'

  let(:views_dir) { File.expand_path('../src/views', __dir__) }
  let(:shared_markup) { File.read(File.join(views_dir, 'shared.liquid')) }
  let(:full_markup) { "#{shared_markup}\n#{File.read(File.join(views_dir, 'full.liquid'))}" }
  let(:half_horizontal_markup) { "#{shared_markup}\n#{File.read(File.join(views_dir, 'half_horizontal.liquid'))}" }
  let(:half_vertical_markup) { "#{shared_markup}\n#{File.read(File.join(views_dir, 'half_vertical.liquid'))}" }
  let(:quadrant_markup) { "#{shared_markup}\n#{File.read(File.join(views_dir, 'quadrant.liquid'))}" }

  let(:sample_data) do
    JSON.parse(File.read(File.expand_path('../assets/demo/sample-data.json', __dir__)))
  end

  DEVICE_SPECS = {
    'og_png' => { width: 800, height: 480, bit_depth: 1 },
    'og_bwry' => { width: 800, height: 480, bit_depth: 2 },
    'v2' => { width: 1040, height: 780, bit_depth: 4 },
    'frame' => { width: 2560, height: 1440, bit_depth: 4 }
  }.freeze

  def markup_mocks(overrides = {}, device: 'og_png', orientation: 'landscape')
    is_frame = device == 'frame'
    spec = DEVICE_SPECS.fetch(device || 'og_png', DEVICE_SPECS['og_png'])
    dev_info = "#{spec[:width]}x#{spec[:height]} · #{orientation} · #{spec[:bit_depth]}-bit"
    vars = sample_data.merge(
      'show_details' => true,
      'resolved_title' => 'Devel TRMNL 3P',
      'resolved_instance' => sample_data['metadata'],
      'is_frame' => is_frame,
      'device_width' => spec[:width],
      'device_height' => spec[:height],
      'device_orientation' => orientation,
      'device_bit_depth' => spec[:bit_depth],
      'dev_device_info' => dev_info
    ).merge(overrides)

    {
      MARKUP_URL => {
        json: {
          'markup' => full_markup,
          'markup_half_horizontal' => half_horizontal_markup,
          'markup_half_vertical' => half_vertical_markup,
          'markup_quadrant' => quadrant_markup,
          'merge_variables' => vars
        }
      }
    }
  end

  context 'with default sample data' do
    %w[full half_horizontal half_vertical quadrant].each do |view|
      it "renders the #{view} view without overflow or problems" do
        screen = trmnl.render(view:, mocks: markup_mocks)
        expect(screen).to have_text('Example Value')
        expect(screen).to have_text('42')
        expect(screen).to have_no_overflow(except: '.highcharts-container')
        expect(screen).to have_no_problems
        expect(screen).to have_no_leaked_text
        expect(screen).to have_ink
      end
    end

    it 'renders cleanly at large text scale without overflow' do
      screen = trmnl.render(view: 'full', text_scale: 'large', mocks: markup_mocks)
      expect(screen).to have_text('42')
      expect(screen).to have_no_overflow(except: '.highcharts-container')
      expect(screen).to have_no_problems
    end

    it 'renders personalized 3P greeting and custom status note from user preferences' do
      screen = trmnl.render(
        view: 'full',
        mocks: markup_mocks({
          'resolved_title' => 'Hi Ronak — Edge Status',
          'value' => '42%',
          'status_description' => 'Focusing on Q4 launch'
        })
      )
      expect(screen).to have_text('Hi Ronak')
      expect(screen).to have_text('42%')
      expect(screen).to have_text('Focusing on Q4 launch')
      expect(screen).to have_no_overflow(except: '.highcharts-container')
      expect(screen).to have_no_problems
    end

    it 'hides secondary metrics when show_details preference is false' do
      screen = trmnl.render(view: 'full', mocks: markup_mocks({ 'show_details' => false }))
      expect(screen).to have_text('42')
      expect(screen).not_to have_text('Metric 1')
      expect(screen).to have_no_overflow(except: '.highcharts-container')
    end
  end

  # Stress-test realistic data edge cases across devices, orientations, and all 4 views.
  # Output is parsed by `scripts/generate-layout-tests-md.js` to build `tests/LAYOUT_TESTS.md`.
  context 'data variation scenarios' do
    scenarios = [
      {
        id: 'empty',
        label: 'Empty / no-data state',
        payload: { 'has_data' => false, 'resolved_instance' => '' },
        expected_text: 'SETUP'
      },
      {
        id: 'minimal',
        label: 'Minimal / ultra-short values',
        payload: {
          'has_data' => true,
          'title' => 'OK',
          'value' => '1',
          'status' => 'success',
          'status_label' => 'Up',
          'status_description' => 'OK',
          'metadata' => '1m',
          'resolved_instance' => '1m',
          'detail_1' => '1',
          'detail_2' => '2',
          'detail_3' => '3'
        },
        expected_text: 'OK'
      },
      {
        id: 'long_text',
        label: 'Very long text & unbreakable words',
        payload: {
          'has_data' => true,
          'title' => 'Supercalifragilistic Infrastructure Telemetry Summary Report',
          'value' => 'Synchronization',
          'status' => 'warning',
          'status_label' => 'Degraded',
          'status_description' => 'Microservices orchestration pipeline experiencing elevated latency across us-east-1.',
          'metadata' => 'Updated 15m ago',
          'resolved_instance' => 'Updated 15m ago',
          'detail_1' => '100,000',
          'detail_2' => '99.99%',
          'detail_3' => '1,234ms'
        },
        expected_text: 'Supercalifragilistic'
      },
      {
        id: 'dense',
        label: 'Dense / high-volume data',
        payload: {
          'has_data' => true,
          'title' => 'Active Requests Per Minute',
          'value' => '999,999',
          'status' => 'success',
          'status_label' => 'Peak Traffic',
          'status_description' => 'All 12 regional edge clusters healthy with 99.98% cache hit ratio.',
          'metadata' => 'Synced 12:45 UTC',
          'resolved_instance' => 'Synced 12:45 UTC',
          'detail_1' => '12,345',
          'detail_2' => '99.98%',
          'detail_3' => '450 ms'
        },
        expected_text: '999,999'
      },
      {
        id: 'toggled',
        label: '3P preferences (greeting + details hidden)',
        payload: {
          'has_data' => true,
          'title' => 'Fallback Instance Title',
          'resolved_title' => 'Hi Alex — Focus Mode',
          'value' => '0%',
          'status' => 'error',
          'status_label' => 'Offline',
          'status_description' => 'Secondary details hidden via 3P settings preference.',
          'metadata' => '23:59',
          'resolved_instance' => '23:59',
          'show_details' => false,
          'detail_1' => '0',
          'detail_2' => '0',
          'detail_3' => '0'
        },
        expected_text: '0%'
      },
      {
        id: 'dark_mode',
        label: 'Dark mode (inverted palette)',
        payload: {},
        dark_mode: true,
        expected_text: 'Example Value'
      }
    ]

    targets = %w[og_png og_bwry v2 frame]

    scenarios.each do |scenario|
      context "[#{scenario[:id]}] #{scenario[:label]}" do
        targets.each do |device|
          %w[landscape portrait].each do |orientation|
            %w[full half_horizontal half_vertical quadrant].each do |view|
              it "renders on #{device} (#{orientation}, #{view})" do
                render_opts = {
                  view:,
                  device:,
                  orientation:,
                  mocks: markup_mocks(scenario[:payload], device:, orientation:)
                }
                render_opts[:palette] = 'color-6a' if device == 'frame'
                render_opts[:dark_mode] = true if scenario[:dark_mode]
                screen = trmnl.render(**render_opts)
                expect(screen.text.gsub(/\s+/, ' ')).to include(scenario[:expected_text])
                expect(screen).to have_no_cut_text
                expect(screen).to have_no_overflow(except: '.highcharts-container')
                expect(screen).to have_no_problems
              end
            end
          end
        end
      end
    end
  end
end
